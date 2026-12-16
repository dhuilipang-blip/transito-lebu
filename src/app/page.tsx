"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  FileCheck2,
  MapPin,
  Phone,
  Mail,
  User,
  Stethoscope,
  Car,
  Info,
  Building2,
  CreditCard,
  Landmark,
  Wallet,
  Receipt,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  ScanLine,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import LebuBrand from "@/components/LebuBrand";
import CarnetQrScanner, { type ScanResult } from "@/components/CarnetQrScanner";
import { formatRut, isValidRut, rutToDb, cleanRut } from "@/lib/rut";
import {
  SECTORES,
  TRAMITES,
  CLASES,
  tramiteRequierePrueba,
  examenesParaTramite,
  documentosParaTramite,
  JORNADAS,
  slotsParaJornada,
  DOCTORES,
  VALORES_TRAMITE,
  formatCLP,
  METODOS_PAGO,
  BANCOS_CHILE,
  type Tramite,
  type JornadaKey,
  type MetodoPago,
} from "@/lib/constants";
import { nextBusinessDays, formatDateLong, isBusinessDay } from "@/lib/dates";
import {
  countBookingsBySlot,
  createBooking,
  getBookedHours,
  generateOperacionCode,
  findBookingsByRut,
  findBookingByFolio,
  cancelBooking,
  type BookingRecord,
  type PaymentStatus,
} from "@/lib/bookings";
import { isSupabaseConfigured } from "@/lib/supabase";

type Step = 1 | 2 | 3 | 4 | 5 | 6;

const STEPS: { id: Step; title: string; short: string; icon: typeof User }[] = [
  { id: 1, title: "Solicitud", short: "Datos", icon: User },
  { id: 2, title: "Analiza", short: "Documentos", icon: FileCheck2 },
  { id: 3, title: "Prueba", short: "Exámenes", icon: Car },
  { id: 4, title: "Doctor", short: "Evaluación", icon: Stethoscope },
  { id: 5, title: "Agenda", short: "Hora", icon: CalendarDays },
  { id: 6, title: "Pago", short: "Pago", icon: CreditCard },
];

type FormData = {
  rut: string;
  nombre: string;
  telefono: string;
  correo: string;
  sector: string;
  tramite: Tramite | "";
  clase: string;
};

const initialForm: FormData = {
  rut: "",
  nombre: "",
  telefono: "+56 9 ",
  correo: "",
  sector: "",
  tramite: "",
  clase: "",
};

export default function Home() {
  const [portalView, setPortalView] = useState<"reserva" | "consulta">("reserva");
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<FormData>(initialForm);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [docsChecked, setDocsChecked] = useState<Record<string, boolean>>({});
  const [doctorId, setDoctorId] = useState<string>("");
  const [fecha, setFecha] = useState<string>("");
  const [jornada, setJornada] = useState<JornadaKey | "">("");
  const [hora, setHora] = useState<string>("");
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [cupos, setCupos] = useState<Record<string, { manana: number; tarde: number }>>({});
  const [bookedHours, setBookedHours] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>("");
  const [confirmation, setConfirmation] = useState<BookingRecord | null>(null);

  // Paso 6: Pago
  const [metodoPago, setMetodoPago] = useState<MetodoPago | "">("");
  const [bancoId, setBancoId] = useState<string>("");
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState<string>("");
  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [emailStatusMsg, setEmailStatusMsg] = useState<string>("");

  // Autocompletado ciudadano (Paso 1)
  const [rutLookup, setRutLookup] = useState<
    | { status: "idle" | "loading" }
    | { status: "found"; origen: "padron_municipal" | "historial" }
    | { status: "not_found" }
    | { status: "error" }
  >({ status: "idle" });
  const [lastLookupRut, setLastLookupRut] = useState<string>("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [carnetScanMsg, setCarnetScanMsg] = useState<string>("");

  // Init available dates (next 20 business days)
  useEffect(() => {
    let cancelled = false;
    const dates = nextBusinessDays(20);
    // schedule to avoid sync setState in effect body
    Promise.resolve().then(() => {
      if (!cancelled) setAvailableDates(dates);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load cupos for visible dates
  useEffect(() => {
    if (availableDates.length === 0) return;
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        availableDates.map(async (d) => {
          const [m, t] = await Promise.all([
            countBookingsBySlot(d, "manana"),
            countBookingsBySlot(d, "tarde"),
          ]);
          return [d, { manana: m, tarde: t }] as const;
        })
      );
      if (!cancelled) {
        const map: Record<string, { manana: number; tarde: number }> = {};
        for (const [d, v] of entries) map[d] = v;
        setCupos(map);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [availableDates, confirmation]);

  // Load booked hours when fecha/jornada changes
  useEffect(() => {
    if (!fecha || !jornada) return;
    let cancelled = false;
    void (async () => {
      const hours = await getBookedHours(fecha, jornada);
      if (!cancelled) {
        setBookedHours(hours);
        setLoadingSlots(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fecha, jornada, confirmation]);

  const rutValid = isValidRut(form.rut);
  const rutTouched = touched.rut;

  // Auto-consulta padrón cuando el RUT es válido
  useEffect(() => {
    if (!rutValid) return;
    const rutNorm = rutToDb(form.rut);
    if (rutNorm === lastLookupRut) return;
    const timer = setTimeout(() => {
      void (async () => {
        setRutLookup({ status: "loading" });
        setLastLookupRut(rutNorm);
        try {
          const res = await fetch(`/api/ciudadano/${encodeURIComponent(rutNorm)}`, { cache: "no-store" });
          const data = (await res.json()) as {
            encontrado: boolean;
            origen: "padron_municipal" | "historial" | "no_encontrado";
            datos?: { nombreCompleto: string; telefono: string; correo: string; sector: string; claseAnterior?: string };
          };
          setForm((current) => {
            if (rutToDb(current.rut) !== rutNorm) return current;
            if (data.encontrado && data.datos) {
              return {
                ...current,
                nombre: current.nombre.trim() ? current.nombre : data.datos!.nombreCompleto,
                telefono: current.telefono.replace(/\D/g, "").length > 3 ? current.telefono : data.datos!.telefono,
                correo: current.correo.trim() ? current.correo : data.datos!.correo,
                sector: current.sector ? current.sector : data.datos!.sector,
                clase: current.clase ? current.clase : (data.datos!.claseAnterior ?? current.clase),
              };
            }
            return current;
          });
          if (data.encontrado && data.datos) {
            setRutLookup({ status: "found", origen: data.origen === "historial" ? "historial" : "padron_municipal" });
          } else {
            setRutLookup({ status: "not_found" });
          }
        } catch {
          setRutLookup({ status: "error" });
        }
      })();
    }, 350);
    return () => clearTimeout(timer);
  }, [rutValid, form.rut, lastLookupRut]);

  const nombreValid = form.nombre.trim().length >= 5 && form.nombre.trim().includes(" ");
  const telefonoClean = form.telefono.replace(/\s/g, "");
  const telefonoValid = /^\+569\d{8}$/.test(telefonoClean);
  const correoValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.correo.trim());
  const sectorValid = form.sector !== "";
  const tramiteValid = form.tramite !== "";
  const claseValid = form.clase !== "";
  const monto = form.tramite ? VALORES_TRAMITE[form.tramite] : 0;

  const step1Valid =
    rutValid && nombreValid && telefonoValid && correoValid && sectorValid && tramiteValid && claseValid;

  const docs = useMemo(
    () => (form.tramite ? documentosParaTramite(form.tramite) : []),
    [form.tramite]
  );
  const allDocsChecked = docs.length > 0 && docs.every((d) => docsChecked[d.id]);

  const requierePrueba = form.tramite ? tramiteRequierePrueba(form.tramite) : false;
  const examenes = form.tramite ? examenesParaTramite(form.tramite) : [];

  const step4Valid = doctorId !== "";

  const selectedJornada = jornada ? JORNADAS[jornada] : null;
  const slots = jornada ? slotsParaJornada(jornada) : [];
  const cuposUsados = fecha && jornada ? (cupos[fecha]?.[jornada] ?? 0) : 0;
  const cuposTotal = selectedJornada?.cupos ?? 0;
  const cuposDisponibles = Math.max(0, cuposTotal - cuposUsados);
  const step5Valid = Boolean(fecha && jornada && hora);

  function markTouched(field: string) {
    setTouched((t) => ({ ...t, [field]: true }));
  }

  function handleRutChange(value: string) {
    const formatted = formatRut(value);
    setForm((f) => ({ ...f, rut: formatted }));
    const cleaned = cleanRut(formatted);
    if (cleaned.length < 8) {
      setRutLookup({ status: "idle" });
      setLastLookupRut("");
    } else if (cleaned.length >= 8) {
      // if changed to a different valid-length rut, allow re-lookup
      const normalized = rutToDb(formatted);
      if (normalized !== lastLookupRut) {
        // keep status; effect will trigger when valid
      }
    }
  }

  function handleTelefonoChange(value: string) {
    // keep prefix +56 9 and only digits after
    let digits = value.replace(/[^0-9]/g, "");
    // remove leading 56 or 569 if user typed them
    if (digits.startsWith("569")) digits = digits.slice(3);
    else if (digits.startsWith("56")) digits = digits.slice(2);
    else if (digits.startsWith("9")) digits = digits.slice(1);
    digits = digits.slice(0, 8);
    const formatted = digits.length > 0 ? `+56 9 ${digits.slice(0, 4)}${digits.length > 4 ? " " + digits.slice(4) : ""}` : "+56 9 ";
    setForm((f) => ({ ...f, telefono: formatted }));
  }


  function handleCarnetDetected(result: ScanResult) {
    setScannerOpen(false);
    const formatted = formatRut(result.rut);
    setTouched((t) => ({ ...t, rut: true }));
    setRutLookup({ status: "idle" });
    setLastLookupRut("");
    // Mantener el RUN real escaneado y limpiar datos previos para evitar mezcla.
    setForm((f) => ({
      ...f,
      rut: formatted,
      nombre: "",
      telefono: "+56 9 ",
      correo: "",
      sector: "",
      clase: "",
    }));
    setCarnetScanMsg(`Cédula escaneada correctamente (RUN detectado${result.serial ? ` · N° doc. ${result.serial}` : ""}).`);

    setTimeout(() => {
      void (async () => {
        const rutNorm = rutToDb(formatted);
        if (!isValidRut(formatted)) return;
        setRutLookup({ status: "loading" });
        setLastLookupRut(rutNorm);
        try {
          const res = await fetch(`/api/ciudadano/${encodeURIComponent(rutNorm)}`, { cache: "no-store" });
          const data = (await res.json()) as {
            encontrado: boolean;
            origen: "padron_municipal" | "historial" | "no_encontrado";
            datos?: { nombreCompleto: string; telefono: string; correo: string; sector: string; claseAnterior?: string };
          };
          setForm((current) => {
            if (rutToDb(current.rut) !== rutNorm) return current;
            if (data.encontrado && data.datos) {
              return {
                ...current,
                nombre: data.datos.nombreCompleto,
                telefono: data.datos.telefono || "+56 9 ",
                correo: data.datos.correo || "",
                sector: data.datos.sector || "",
                clase: data.datos.claseAnterior || "",
              };
            }
            // RUN real válido pero sin antecedentes: conservar RUN y dejar datos para ingreso manual.
            return {
              ...current,
              nombre: "",
              telefono: "+56 9 ",
              correo: "",
              sector: "",
              clase: "",
            };
          });
          if (data.encontrado && data.datos) {
            setCarnetScanMsg(`Cédula escaneada correctamente (RUN detectado${result.serial ? ` · N° doc. ${result.serial}` : ""}). Datos recuperados.`);
            setRutLookup({ status: "found", origen: data.origen === "historial" ? "historial" : "padron_municipal" });
          } else {
            setCarnetScanMsg("Cédula validada correctamente. Complete sus datos de contacto.");
            setRutLookup({ status: "not_found" });
          }
        } catch {
          setRutLookup({ status: "error" });
        }
      })();
    }, 0);
  }

  function goNext() {
    setSubmitError("");
    if (step === 1) {
      setTouched({ rut: true, nombre: true, telefono: true, correo: true, sector: true, tramite: true, clase: true });
      if (!step1Valid) return;
      setStep(2);
    } else if (step === 2) {
      if (!allDocsChecked) return;
      setStep(3);
    } else if (step === 3) {
      setStep(4);
    } else if (step === 4) {
      if (!step4Valid) return;
      setStep(5);
    } else if (step === 5) {
      if (!step5Valid) return;
      setStep(6);
    }
  }

  function goBack() {
    setSubmitError("");
    if (step > 1) setStep((s) => (s - 1) as Step);
  }

  async function handleConfirmarReserva() {
    setSubmitError("");
    setPaymentNotice("");
    if (!step5Valid || !form.tramite) return;
    if (!step1Valid) { setStep(1); return; }
    if (!allDocsChecked) { setStep(2); return; }
    if (!metodoPago) { setSubmitError("Seleccione un medio de pago para continuar."); return; }
    if (metodoPago === "transferencia" && !bancoId) { setSubmitError("Seleccione el banco desde el cual realizará la transferencia."); return; }

    const isCaja = metodoPago === "caja";
    const pago_estado: PaymentStatus = isCaja ? "pendiente_caja" : "pagado";
    const banco = metodoPago === "transferencia"
      ? (BANCOS_CHILE.find((b) => b.id === bancoId)?.nombre ?? "")
      : metodoPago === "webpay"
      ? "Webpay Plus (Transbank)"
      : "Caja Municipal";
    const codigo_operacion = isCaja ? "" : generateOperacionCode();
    const pagado_at = isCaja ? "" : new Date().toISOString();

    setSubmitting(true);
    if (!isCaja) setPaymentProcessing(true);

    // Simulación de pasarela (sandbox) para transferencia/webpay
    if (!isCaja) {
      await new Promise((r) => setTimeout(r, 1800));
    }

    const result = await createBooking({
      rut: rutToDb(form.rut),
      nombre: form.nombre.trim(),
      telefono: telefonoClean,
      correo: form.correo.trim().toLowerCase(),
      sector: form.sector,
      tramite: form.tramite,
      clase: form.clase,
      requiere_prueba: requierePrueba,
      fecha,
      jornada: jornada as "manana" | "tarde",
      hora,
      doctor: DOCTORES.find((d) => d.id === doctorId)?.nombre ?? doctorId,
      documentos: docs.filter((d) => docsChecked[d.id]).map((d) => d.label),
      monto_clp: monto,
      metodo_pago: metodoPago,
      banco,
      codigo_operacion,
      pago_estado,
      pagado_at,
    });
    setSubmitting(false);
    setPaymentProcessing(false);
    if (!result.ok) {
      setSubmitError(result.error);
      if (fecha && jornada) {
        const hours = await getBookedHours(fecha, jornada);
        setBookedHours(hours);
        setHora("");
      }
      setStep(5);
      return;
    }
    setPaymentNotice(isCaja ? "Reserva registrada. El pago quedará pendiente en Caja Municipal." : "Pago confirmado en modo demostración (sandbox).");
    setConfirmation(result.booking);

    // Envío automático de comprobante por correo (no bloquea la confirmación)
    void (async () => {
      setEmailStatus("sending");
      setEmailStatusMsg("");
      try {
        const res = await fetch("/api/enviar-comprobante", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            folio: result.booking.folio,
            nombre: result.booking.nombre,
            rut: result.booking.rut,
            email: result.booking.correo,
            telefono: result.booking.telefono,
            tramite: result.booking.tramite,
            claseLicencia: result.booking.clase,
            fecha: formatDateLong(result.booking.fecha),
            hora: `${result.booking.hora} hrs`,
            jornada: result.booking.jornada === "manana" ? "Mañana (08:30 - 13:00 hrs)" : "Tarde (14:30 - 17:00 hrs)",
            box: result.booking.doctor,
            valorPagado: formatCLP(result.booking.monto_clp),
            metodoPago:
              result.booking.metodo_pago === "transferencia"
                ? `Transferencia - ${result.booking.banco}`
                : result.booking.metodo_pago === "webpay"
                ? "Tarjeta (Webpay Plus)"
                : "Caja Municipal",
            numeroOperacion: result.booking.codigo_operacion || "",
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (res.ok && data.ok) {
          setEmailStatus("sent");
          setEmailStatusMsg(`Comprobante enviado al correo: ${result.booking.correo}`);
        } else {
          setEmailStatus("error");
          setEmailStatusMsg(data.error || "No se pudo enviar el comprobante por correo.");
        }
      } catch {
        setEmailStatus("error");
        setEmailStatusMsg("No se pudo enviar el comprobante por correo (error de conexión).");
      }
    })();
  }

  function resetAll() {
    setStep(1);
    setForm(initialForm);
    setTouched({});
    setDocsChecked({});
    setDoctorId("");
    setFecha("");
    setJornada("");
    setHora("");
    setSubmitError("");
    setConfirmation(null);
    setMetodoPago("");
    setBancoId("");
    setPaymentProcessing(false);
    setPaymentNotice("");
    setRutLookup({ status: "idle" });
    setLastLookupRut("");
    setScannerOpen(false);
    setCarnetScanMsg("");
    setEmailStatus("idle");
    setEmailStatusMsg("");
    setPortalView("reserva");
  }

  function goHome() {
    resetAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const selectedDoctor = DOCTORES.find((d) => d.id === doctorId);

  return (
    <div className="min-h-full flex flex-col">
      {/* Top bar */}
      <div className="bg-[#071A33] text-white/90 text-xs">
        <div className="mx-auto max-w-6xl px-4 py-2 flex flex-col sm:flex-row gap-1 sm:gap-4 items-start sm:items-center justify-between">
          <span className="flex items-center gap-2">
            <Building2 className="size-3.5 text-[#D4A017]" />
            Ilustre Municipalidad de Lebu · Dirección de Tránsito y Transporte Público
          </span>
          <span className="flex items-center gap-3 text-white/70">
            <span className="flex items-center gap-1"><Phone className="size-3" /> (41) 251 2000</span>
            <span className="hidden sm:inline">|</span>
            <span className="flex items-center gap-1"><MapPin className="size-3" /> Av. Saavedra N° 465, Lebu</span>
          </span>
        </div>
      </div>

      {/* Header */}
      <header className="bg-[#0B2545] text-white border-b-4 border-[#D4A017]">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:py-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <button
            type="button"
            onClick={goHome}
            className="text-left cursor-pointer rounded-lg transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A017]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B2545]"
            aria-label="Volver al inicio"
            title="Volver al inicio"
          >
            <LebuBrand variant="dark" size="md" />
          </button>
          <div className="lg:text-right">
            <p className="text-[11px] tracking-[0.2em] uppercase text-[#D4A017] font-semibold">
              Sistema de Reservas de Horas Online
            </p>
            <h1 className="text-lg sm:text-xl font-semibold leading-tight text-white mt-1">
              Licencias de Conducir
            </h1>
            <p className="text-xs sm:text-sm text-white/70 mt-0.5">
              Atención presencial con hora agendada
            </p>
            <Link
              href="/admin"
              className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-3.5 py-1.5 text-[11px] font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors"
            >
              <ShieldCheck className="size-3.5 text-[#D4A017]" />
              Acceso Institucional
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
        {/* Status banner */}
        {!isSupabaseConfigured && !confirmation && (
          <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900 text-sm">
            <Info className="size-5 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-medium">Modo demostración (respaldo local)</p>
              <p className="text-amber-800/90">
                La base de datos no está configurada. Las reservas se guardarán temporalmente en este navegador hasta conectar Supabase (<code className="text-xs bg-amber-100 px-1 rounded">NEXT_PUBLIC_SUPABASE_URL</code> y <code className="text-xs bg-amber-100 px-1 rounded">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>).
              </p>
            </div>
          </div>
        )}

        <div className="mb-6">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button type="button" onClick={goHome} className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${portalView === "reserva" ? "bg-[#0B2545] text-white" : "text-slate-600 hover:bg-slate-50"}`}>
              Nueva Reserva de Hora
            </button>
            <button type="button" onClick={() => setPortalView("consulta")} className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${portalView === "consulta" ? "bg-[#0B2545] text-white" : "text-slate-600 hover:bg-slate-50"}`}>
              Consultar / Anular mi Hora
            </button>
          </div>
        </div>

        {portalView === "consulta" ? (
          <ConsultaReservaView onShowComprobante={(b) => { setConfirmation(b); setPortalView("reserva"); }} />
        ) : confirmation ? (
          <ConfirmationView
            booking={confirmation}
            onNew={resetAll}
            notice={paymentNotice}
            emailStatus={emailStatus}
            emailStatusMsg={emailStatusMsg}
          />
        ) : (
          <>
            {/* Stepper */}
            <nav aria-label="Progreso de la solicitud" className="mb-6">
              <ol className="flex items-stretch gap-2 sm:gap-3">
                {STEPS.map((s, idx) => {
                  const Icon = s.icon;
                  const status = s.id === step ? "current" : s.id < step ? "done" : "todo";
                  return (
                    <li key={s.id} className="flex-1 min-w-0">
                      <div
                        className={[
                          "flex items-center gap-2 sm:gap-3 rounded-lg border px-2 sm:px-4 py-3 h-full transition-colors",
                          status === "current"
                            ? "bg-[#0B2545] text-white border-[#0B2545] shadow-sm"
                            : status === "done"
                            ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                            : "bg-white text-slate-500 border-slate-200",
                        ].join(" ")}
                      >
                        <div
                          className={[
                            "flex items-center justify-center size-8 sm:size-9 rounded-full shrink-0 text-sm font-semibold",
                            status === "current"
                              ? "bg-[#D4A017] text-[#0B2545]"
                              : status === "done"
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-100 text-slate-500 border border-slate-200",
                          ].join(" ")}
                        >
                          {status === "done" ? <CheckCircle2 className="size-5" /> : <Icon className="size-4 sm:size-5" />}
                        </div>
                        <div className="min-w-0 hidden sm:block">
                          <p className={`text-[10px] uppercase tracking-wider font-semibold ${status === "current" ? "text-white/70" : status === "done" ? "text-emerald-700" : "text-slate-400"}`}>
                            Paso {idx + 1}
                          </p>
                          <p className="text-sm font-medium truncate">{s.title}</p>
                        </div>
                        <span className="sm:hidden text-xs font-medium truncate">{s.short}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Main card */}
              <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 sm:px-7 py-5 border-b border-slate-200 bg-slate-50/70">
                  <p className="text-xs font-semibold tracking-wider uppercase text-[#163A63]">
                    Paso {step} de 6
                  </p>
                  <h2 className="text-xl font-semibold text-[#0B2545] mt-1">
                    {STEPS[step - 1].title}
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    {step === 1 && "Complete sus datos personales y el trámite que desea realizar."}
                    {step === 2 && "Revise y confirme que cuenta con los documentos exigidos para su trámite."}
                    {step === 3 && "Revise si su trámite requiere exámenes teórico y/o práctico."}
                    {step === 4 && "Seleccione el box de atención para su evaluación médica y psicotécnica."}
                    {step === 5 && "Elija una fecha hábil y una jornada disponible para su atención."}
                    {step === 6 && "Revise el valor del trámite y seleccione un medio de pago para confirmar su reserva."}
                  </p>
                </div>

                <div className="px-5 sm:px-7 py-6">
                  {step === 1 && (
                    <StepSolicitud
                      form={form}
                      rutValid={rutValid}
                      rutTouched={rutTouched}
                      rutLookup={rutLookup}
                      carnetScanMsg={carnetScanMsg}
                      nombreValid={nombreValid}
                      telefonoValid={telefonoValid}
                      correoValid={correoValid}
                      touched={touched}
                      onRutChange={(v) => { setCarnetScanMsg(""); handleRutChange(v); }}
                      onTelefonoChange={handleTelefonoChange}
                      onOpenScanner={() => setScannerOpen(true)}
                      onChange={(field, value) => {
                        setForm((f) => ({ ...f, [field]: value }));
                        if (field === "tramite") setDocsChecked({});
                      }}
                      onBlur={markTouched}
                    />
                  )}

                  {step === 2 && (
                    <StepAnaliza
                      tramite={form.tramite as Tramite}
                      docs={docs}
                      checked={docsChecked}
                      onToggle={(id) => setDocsChecked((c) => ({ ...c, [id]: !c[id] }))}
                    />
                  )}

                  {step === 3 && form.tramite && (
                    <StepPrueba tramite={form.tramite} requierePrueba={requierePrueba} examenes={examenes} />
                  )}

                  {step === 4 && (
                    <StepDoctor selected={doctorId} onSelect={setDoctorId} />
                  )}

                  {step === 5 && (
                    <StepAgenda
                      availableDates={availableDates}
                      cupos={cupos}
                      fecha={fecha}
                      jornada={jornada}
                      hora={hora}
                      slots={slots}
                      bookedHours={bookedHours}
                      loadingSlots={loadingSlots}
                      onSelectFecha={(d) => { setFecha(d); setHora(""); setBookedHours([]); if (jornada) setLoadingSlots(true); }}
                      onSelectJornada={(j) => { setJornada(j); setHora(""); setBookedHours([]); if (fecha) setLoadingSlots(true); }}
                      onSelectHora={setHora}
                      cuposDisponibles={cuposDisponibles}
                      cuposTotal={cuposTotal}
                    />
                  )}

                  {step === 6 && form.tramite && (
                    <StepPago
                      tramite={form.tramite}
                      monto={monto}
                      metodoPago={metodoPago}
                      bancoId={bancoId}
                      onSelectMetodo={(m) => { setMetodoPago(m); setSubmitError(""); }}
                      onSelectBanco={setBancoId}
                      processing={paymentProcessing}
                    />
                  )}

                  {submitError && (
                    <div className="mt-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#A50D25]">
                      <CircleAlert className="size-5 shrink-0 mt-0.5" />
                      <p>{submitError}</p>
                    </div>
                  )}
                </div>

                <div className="px-5 sm:px-7 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={goBack}
                    disabled={step === 1 || submitting}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="size-4" />
                    Volver
                  </button>

                  {step < 6 ? (
                    <button
                      type="button"
                      onClick={goNext}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-medium hover:bg-[#163A63] transition-colors"
                    >
                      Continuar
                      <ChevronRight className="size-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConfirmarReserva}
                      disabled={submitting || !step5Valid}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-medium hover:bg-[#163A63] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {submitting ? (paymentProcessing ? "Procesando pago..." : "Guardando reserva...") : (metodoPago === "caja" ? "Confirmar reserva (pago en caja)" : "Pagar y confirmar reserva")}
                      {!submitting && <CheckCircle2 className="size-4" />}
                    </button>
                  )}
                </div>
              </section>

              {/* Summary sidebar */}
              <aside className="bg-white rounded-xl border border-slate-200 shadow-sm h-fit">
                <div className="px-5 py-4 border-b border-slate-200 bg-[#0B2545] rounded-t-xl">
                  <h3 className="text-sm font-semibold text-white tracking-wide uppercase">Resumen de su solicitud</h3>
                </div>
                <div className="px-5 py-4 space-y-4 text-sm">
                  <SummaryRow label="RUT" value={form.rut || "—"} />
                  <SummaryRow label="Nombre" value={form.nombre || "—"} />
                  <SummaryRow label="Trámite" value={form.tramite || "—"} />
                  <SummaryRow label="Clase" value={CLASES.find((c) => c.value === form.clase)?.label ?? "—"} />
                  <SummaryRow label="Sector" value={form.sector || "—"} />
                  <div className="border-t border-slate-100 pt-3">
                    <SummaryRow
                      label="Modalidad"
                      value={form.tramite ? (requierePrueba ? "Con prueba teórica/práctica" : "Sin prueba práctica") : "—"}
                      highlight={Boolean(form.tramite)}
                      tone={requierePrueba ? "warn" : "ok"}
                    />
                  </div>
                  <SummaryRow label="Box médico" value={selectedDoctor?.box ?? "—"} />
                  <SummaryRow label="Fecha" value={fecha ? formatDateLong(fecha) : "—"} />
                  <SummaryRow label="Jornada" value={jornada ? `${JORNADAS[jornada].label} (${JORNADAS[jornada].horario})` : "—"} />
                  <SummaryRow label="Hora" value={hora || "—"} />
                  <div className="border-t border-slate-100 pt-3">
                    <SummaryRow label="Valor trámite" value={monto > 0 ? formatCLP(monto) : "—"} />
                    <SummaryRow label="Medio de pago" value={metodoPago ? (METODOS_PAGO.find(m=>m.id===metodoPago)?.label ?? "—") : "—"} />
                    {metodoPago === "transferencia" && <SummaryRow label="Banco" value={BANCOS_CHILE.find(b=>b.id===bancoId)?.nombre ?? "—"} />}
                  </div>
                </div>
                <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 rounded-b-xl">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    <span className="font-medium text-slate-600">Nota:</span> La reserva está sujeta a validación de documentos en ventanilla. Presente los originales el día de su atención.
                  </p>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>

      <footer className="mt-auto bg-[#071A33] text-white/80 text-xs">
        <div className="mx-auto max-w-6xl px-4 py-5 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div>
            <p className="font-medium text-white/90">Ilustre Municipalidad de Lebu</p>
            <p className="text-white/60 mt-0.5">Dirección de Tránsito · Av. Saavedra N° 465, Lebu, Región del Biobío</p>
          </div>
          <div className="text-white/60 text-left sm:text-right space-y-1.5">
            <p>Horario de atención: Lunes a Viernes 08:30 - 14:00 hrs</p>
            <p>© {2026} Municipalidad de Lebu</p>
            <Link href="/admin" className="inline-flex items-center gap-1.5 text-white/70 hover:text-white transition-colors">
              <ShieldCheck className="size-3.5 text-[#D4A017]" />
              Acceso Institucional
            </Link>
          </div>
        </div>
      </footer>

      <CarnetQrScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleCarnetDetected}
      />
    </div>
  );
}

function SummaryRow({
  label,
  value,
  highlight,
  tone,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  tone?: "ok" | "warn";
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-slate-500 shrink-0">{label}</span>
      <span
        className={[
          "text-right font-medium",
          highlight && tone === "warn" ? "text-amber-700" : "",
          highlight && tone === "ok" ? "text-emerald-700" : "",
          !highlight ? "text-slate-800" : "",
        ].join(" ")}
      >
        {value}
      </span>
    </div>
  );
}

function FieldLabel({ htmlFor, children, required }: { htmlFor: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700 mb-1.5">
      {children} {required && <span className="text-[#C8102E]">*</span>}
    </label>
  );
}

function InputHint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1.5 text-xs text-slate-500">{children}</p>;
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1.5 text-xs text-[#C8102E] flex items-center gap-1">
      <CircleAlert className="size-3.5" />
      {children}
    </p>
  );
}

function StepSolicitud({
  form,
  rutValid,
  rutTouched,
  rutLookup,
  carnetScanMsg,
  nombreValid,
  telefonoValid,
  correoValid,
  touched,
  onRutChange,
  onTelefonoChange,
  onChange,
  onBlur,
  onOpenScanner,
}: {
  form: {
    rut: string;
    nombre: string;
    telefono: string;
    correo: string;
    sector: string;
    tramite: Tramite | "";
    clase: string;
  };
  rutValid: boolean;
  rutTouched: boolean;
  rutLookup: { status: "idle" | "loading" } | { status: "found"; origen: "padron_municipal" | "historial" } | { status: "not_found" } | { status: "error" };
  carnetScanMsg: string;
  nombreValid: boolean;
  telefonoValid: boolean;
  correoValid: boolean;
  touched: Record<string, boolean>;
  onRutChange: (v: string) => void;
  onTelefonoChange: (v: string) => void;
  onChange: (field: string, value: string) => void;
  onBlur: (field: string) => void;
  onOpenScanner: () => void;
}) {
  const inputBase =
    "w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 bg-white focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63] transition-colors";
  const inputError = "border-red-300 bg-red-50/30 focus:ring-red-100 focus:border-[#C8102E]";
  const inputOk = "border-slate-300";

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <label htmlFor="rut" className="block text-sm font-medium text-slate-700">
              RUT <span className="text-[#C8102E]">*</span>
            </label>
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#0B2545]/20 bg-[#0B2545]/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-[#0B2545] hover:bg-[#0B2545]/[0.07] transition-colors"
            >
              <ScanLine className="size-3.5" />
              Escanear QR Carnet
            </button>
          </div>
          <div className="relative">
            <input
              id="rut"
              name="rut"
              type="text"
              inputMode="text"
              autoComplete="off"
              placeholder="12.345.678-9"
              value={form.rut}
              onChange={(e) => onRutChange(e.target.value)}
              onBlur={() => onBlur("rut")}
              className={`${inputBase} ${rutTouched && form.rut ? (rutValid ? inputOk : inputError) : inputOk} pr-10`}
              aria-invalid={rutTouched && !!form.rut && !rutValid}
            />
            {rutTouched && form.rut && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                {rutValid ? (
                  <CheckCircle2 className="size-5 text-emerald-600" />
                ) : (
                  <CircleAlert className="size-5 text-[#C8102E]" />
                )}
              </span>
            )}
          </div>
          {rutTouched && form.rut && !rutValid ? (
            <FieldError>RUT inválido. Verifique el dígito verificador.</FieldError>
          ) : (
            <InputHint>Ingrese su RUT manualmente o escanee el QR del reverso de su cédula.</InputHint>
          )}
          {carnetScanMsg && (
            <p className="mt-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5 inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span>{carnetScanMsg}</span>
            </p>
          )}
          {rutValid && rutLookup.status === "loading" && (
            <p className="mt-2 text-xs text-[#0B2545] flex items-center gap-2">
              <span className="inline-block size-3.5 rounded-full border-2 border-[#0B2545]/25 border-t-[#0B2545] animate-spin" />
              Buscando antecedentes en Padrón Comunal de Lebu...
            </p>
          )}
          {rutValid && rutLookup.status === "found" && (
            <p className="mt-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5 inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span>Datos recuperados del Padrón Municipal de Lebu (editable).</span>
            </p>
          )}
          {rutValid && rutLookup.status === "not_found" && (
            <p className="mt-2 text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-md px-2.5 py-1.5">
              Vecino nuevo en sistema: complete sus datos por única vez.
            </p>
          )}
          {rutValid && rutLookup.status === "error" && (
            <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
              No se pudo consultar el padrón en este momento. Puede completar los datos manualmente.
            </p>
          )}

        </div>

        <div>
          <FieldLabel htmlFor="nombre" required>Nombre completo</FieldLabel>
          <input
            id="nombre"
            name="nombre"
            type="text"
            autoComplete="name"
            placeholder="Ej: Juan Andrés Pérez González"
            value={form.nombre}
            onChange={(e) => onChange("nombre", e.target.value)}
            onBlur={() => onBlur("nombre")}
            className={`${inputBase} ${touched.nombre && form.nombre && !nombreValid ? inputError : inputOk}`}
          />
          {touched.nombre && form.nombre && !nombreValid && (
            <FieldError>Ingrese su nombre y apellido completo.</FieldError>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="telefono" required>Teléfono de contacto</FieldLabel>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <Phone className="size-4" />
            </span>
            <input
              id="telefono"
              name="telefono"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+56 9 1234 5678"
              value={form.telefono}
              onChange={(e) => onTelefonoChange(e.target.value)}
              onBlur={() => onBlur("telefono")}
              className={`${inputBase} pl-10 ${touched.telefono && !telefonoValid ? inputError : inputOk}`}
            />
          </div>
          {touched.telefono && !telefonoValid ? (
            <FieldError>Ingrese un celular válido (+56 9 seguido de 8 dígitos).</FieldError>
          ) : (
            <InputHint>Formato: +56 9 1234 5678</InputHint>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="correo" required>Correo electrónico</FieldLabel>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <Mail className="size-4" />
            </span>
            <input
              id="correo"
              name="correo"
              type="email"
              autoComplete="email"
              placeholder="nombre@correo.cl"
              value={form.correo}
              onChange={(e) => onChange("correo", e.target.value)}
              onBlur={() => onBlur("correo")}
              className={`${inputBase} pl-10 ${touched.correo && form.correo && !correoValid ? inputError : inputOk}`}
            />
          </div>
          {touched.correo && form.correo && !correoValid && (
            <FieldError>Ingrese un correo electrónico válido.</FieldError>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="sector" required>Sector en Lebu</FieldLabel>
          <select
            id="sector"
            name="sector"
            value={form.sector}
            onChange={(e) => onChange("sector", e.target.value)}
            onBlur={() => onBlur("sector")}
            className={`${inputBase} ${touched.sector && !form.sector ? inputError : inputOk}`}
          >
            <option value="">Seleccione un sector</option>
            {SECTORES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          {touched.sector && !form.sector && <FieldError>Seleccione su sector.</FieldError>}
        </div>

        <div>
          <FieldLabel htmlFor="tramite" required>Tipo de trámite</FieldLabel>
          <select
            id="tramite"
            name="tramite"
            value={form.tramite}
            onChange={(e) => onChange("tramite", e.target.value)}
            onBlur={() => onBlur("tramite")}
            className={`${inputBase} ${touched.tramite && !form.tramite ? inputError : inputOk}`}
          >
            <option value="">Seleccione un trámite</option>
            {TRAMITES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          {touched.tramite && !form.tramite && <FieldError>Seleccione el tipo de trámite.</FieldError>}
        </div>

        <div className="sm:col-span-2">
          <FieldLabel htmlFor="clase" required>Clase de licencia</FieldLabel>
          <select
            id="clase"
            name="clase"
            value={form.clase}
            onChange={(e) => onChange("clase", e.target.value)}
            onBlur={() => onBlur("clase")}
            className={`${inputBase} ${touched.clase && !form.clase ? inputError : inputOk}`}
          >
            <option value="">Seleccione la clase</option>
            {CLASES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          {touched.clase && !form.clase && <FieldError>Seleccione la clase de licencia.</FieldError>}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 flex gap-3">
        <Info className="size-5 text-[#163A63] shrink-0 mt-0.5" />
        <p>
          Los datos ingresados se utilizarán exclusivamente para la gestión de su reserva en la Dirección de Tránsito
          de la Ilustre Municipalidad de Lebu. Al continuar, usted declara que la información es verídica.
        </p>
      </div>
    </div>
  );
}

function StepAnaliza({
  tramite,
  docs,
  checked,
  onToggle,
}: {
  tramite: Tramite;
  docs: { id: string; label: string; hint?: string }[];
  checked: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  const total = docs.length;
  const done = docs.filter((d) => checked[d.id]).length;
  const allOk = total > 0 && done === total;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-sm text-slate-700">
            Trámite seleccionado: <span className="font-semibold text-[#0B2545]">{tramite}</span>
          </p>
          <p className="text-sm text-slate-500 mt-1">
            Marque cada documento que presenta. Debe contar con todos para continuar.
          </p>
        </div>
        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${allOk ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-amber-50 text-amber-800 border-amber-200"}`}>
          {allOk ? <CheckCircle2 className="size-4" /> : <CircleAlert className="size-4" />}
          {done} de {total} documentos confirmados
        </div>
      </div>

      <div className="space-y-3">
        {docs.map((doc) => {
          const isChecked = Boolean(checked[doc.id]);
          return (
            <label
              key={doc.id}
              className={`flex items-start gap-3 rounded-lg border px-4 py-3.5 cursor-pointer transition-colors ${
                isChecked
                  ? "bg-emerald-50/60 border-emerald-200"
                  : "bg-white border-slate-200 hover:bg-slate-50"
              }`}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => onToggle(doc.id)}
                className="mt-1 size-4 rounded border-slate-300 text-[#0B2545] accent-[#0B2545]"
              />
              <div className="min-w-0">
                <p className={`text-sm font-medium ${isChecked ? "text-emerald-900" : "text-slate-800"}`}>
                  {doc.label}
                </p>
                {doc.hint && <p className="text-xs text-slate-500 mt-0.5">{doc.hint}</p>}
              </div>
            </label>
          );
        })}
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
        <p className="font-medium text-slate-800 mb-1">Validación municipal</p>
        <p className="text-slate-600">
          La Dirección de Tránsito verificará los documentos originales al momento de su atención. Si falta algún documento, la reserva podrá ser reprogramada.
        </p>
      </div>

      {!allOk && (
        <p className="text-sm text-amber-800 flex items-center gap-2">
          <CircleAlert className="size-4" />
          Debe confirmar todos los documentos para continuar al siguiente paso.
        </p>
      )}
    </div>
  );
}

function StepPrueba({
  tramite,
  requierePrueba,
  examenes,
}: {
  tramite: Tramite;
  requierePrueba: boolean;
  examenes: string[];
}) {
  return (
    <div className="space-y-5">
      <div
        className={`rounded-xl border px-5 py-5 ${
          requierePrueba
            ? "bg-amber-50 border-amber-200"
            : "bg-emerald-50 border-emerald-200"
        }`}
      >
        <div className="flex items-start gap-4">
          <div
            className={`size-12 rounded-full flex items-center justify-center shrink-0 ${
              requierePrueba ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {requierePrueba ? <Car className="size-6" /> : <CheckCircle2 className="size-6" />}
          </div>
          <div>
            <p className={`text-xs font-semibold uppercase tracking-wider ${requierePrueba ? "text-amber-800" : "text-emerald-800"}`}>
              Resultado para: {tramite}
            </p>
            <h3 className={`text-xl font-semibold mt-1 ${requierePrueba ? "text-amber-950" : "text-emerald-950"}`}>
              {requierePrueba ? "Con prueba teórica y práctica" : "Sin prueba teórica ni práctica"}
            </h3>
            <p className={`text-sm mt-2 ${requierePrueba ? "text-amber-900/90" : "text-emerald-900/90"}`}>
              {requierePrueba
                ? "Este trámite requiere rendir exámenes. Debe presentarse preparado para la evaluación teórica y la prueba práctica de conducción."
                : "Este trámite no contempla examen teórico ni práctico de conducción. Solo debe completar la evaluación médica/psicotécnica según corresponda."}
            </p>
          </div>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-[#0B2545] mb-3">Exámenes y evaluaciones que rinde</h4>
        <ul className="space-y-2.5">
          {examenes.map((ex, i) => {
            const isNoExam = ex.toLowerCase().includes("sin examen");
            return (
              <li key={i} className="flex items-start gap-3 text-sm">
                <span className={`mt-0.5 size-5 rounded-full flex items-center justify-center shrink-0 ${isNoExam ? "bg-slate-100 text-slate-500" : "bg-[#0B2545] text-white"}`}>
                  {isNoExam ? <span className="block size-2 rounded-full bg-slate-400" /> : <CheckCircle2 className="size-3.5" />}
                </span>
                <span className={isNoExam ? "text-slate-600" : "text-slate-800"}>{ex}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className={`rounded-lg border p-4 ${requierePrueba ? "border-amber-200 bg-white" : "border-slate-200 bg-slate-50 opacity-70"}`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">Examen teórico</p>
          <p className={`text-sm font-medium ${requierePrueba ? "text-amber-800" : "text-slate-600"}`}>
            {requierePrueba ? "Requerido" : "No aplica"}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {requierePrueba ? "Cuestionario sobre normas de tránsito y seguridad vial." : "Exento para este trámite."}
          </p>
        </div>
        <div className={`rounded-lg border p-4 ${requierePrueba ? "border-amber-200 bg-white" : "border-slate-200 bg-slate-50 opacity-70"}`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">Examen práctico</p>
          <p className={`text-sm font-medium ${requierePrueba ? "text-amber-800" : "text-slate-600"}`}>
            {requierePrueba ? "Requerido" : "No aplica"}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {requierePrueba ? "Prueba de conducción en circuito habilitado por la municipalidad." : "Exento para este trámite."}
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        * La modalidad se calcula automáticamente según el tipo de trámite seleccionado (Primera licencia y Extensión de clase = con prueba; Renovación y Duplicado = sin prueba).
      </p>
    </div>
  );
}

function StepDoctor({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        Seleccione el box de atención para su evaluación. La evaluación contempla controles de visión, audiometría y reactimetría según corresponda.
      </p>

      <div className="grid grid-cols-1 gap-4">
        {DOCTORES.map((d) => {
          const active = selected === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => onSelect(d.id)}
              className={`text-left rounded-xl border px-5 py-4 transition-all ${
                active
                  ? "border-[#0B2545] bg-[#0B2545]/[0.03] ring-2 ring-[#0B2545]/20"
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-start gap-4">
                <div className={`size-11 rounded-lg flex items-center justify-center shrink-0 ${active ? "bg-[#0B2545] text-white" : "bg-slate-100 text-slate-600"}`}>
                  <Stethoscope className="size-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className={`font-semibold ${active ? "text-[#0B2545]" : "text-slate-800"}`}>{d.nombre}</p>
                      <p className="text-sm text-slate-600 mt-0.5">{d.detalle}</p>
                    </div>
                    <span className={`inline-flex items-center justify-center size-5 rounded-full border shrink-0 mt-0.5 ${active ? "border-[#0B2545] bg-[#0B2545]" : "border-slate-300 bg-white"}`}>
                      {active && <span className="size-2 rounded-full bg-white" />}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      <MapPin className="size-3" />
                      {d.box}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-100">
                      <Clock className="size-3" />
                      Atención en jornada seleccionada
                    </span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
        <p className="font-medium text-slate-800 mb-1">Evaluación psicotécnica y médica</p>
        <ul className="text-slate-600 space-y-1 list-disc pl-5">
          <li>Control de agudeza visual y campimetría.</li>
          <li>Audiometría básica.</li>
          <li>Prueba de reactimetría y coordinación psicomotora.</li>
          <li>Evaluación general de condiciones físicas para conducir.</li>
        </ul>
      </div>

      {!selected && (
        <p className="text-sm text-amber-800 flex items-center gap-2">
          <CircleAlert className="size-4" />
          Seleccione un box de atención para continuar.
        </p>
      )}
    </div>
  );
}

function StepAgenda({
  availableDates,
  cupos,
  fecha,
  jornada,
  hora,
  slots,
  bookedHours,
  loadingSlots,
  onSelectFecha,
  onSelectJornada,
  onSelectHora,
  cuposDisponibles,
  cuposTotal,
}: {
  availableDates: string[];
  cupos: Record<string, { manana: number; tarde: number }>;
  fecha: string;
  jornada: JornadaKey | "";
  hora: string;
  slots: string[];
  bookedHours: string[];
  loadingSlots: boolean;
  onSelectFecha: (d: string) => void;
  onSelectJornada: (j: JornadaKey) => void;
  onSelectHora: (h: string) => void;
  cuposDisponibles: number;
  cuposTotal: number;
}) {

  return (
    <div className="space-y-6">
      <div>
        <h4 className="text-sm font-semibold text-[#0B2545] mb-2 flex items-center gap-2">
          <CalendarDays className="size-4" />
          1. Seleccione una fecha hábil
        </h4>
        <p className="text-xs text-slate-500 mb-3">Se excluyen fines de semana y feriados chilenos. Mostrando próximos 20 días hábiles.</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-64 overflow-y-auto pr-1">
          {availableDates.map((d) => {
            const info = cupos[d];
            const usedM = info?.manana ?? 0;
            const usedT = info?.tarde ?? 0;
            const remaining = (JORNADAS.manana.cupos - usedM) + (JORNADAS.tarde.cupos - usedT);
            const total = JORNADAS.manana.cupos + JORNADAS.tarde.cupos;
            const soldOut = remaining <= 0;
            const selected = fecha === d;
            const dayLabel = formatDateLong(d).split(",")[0];
            const dateObj = new Date(d + "T00:00:00");
            const short = dateObj.toLocaleDateString("es-CL", { day: "2-digit", month: "short" });
            return (
              <button
                key={d}
                type="button"
                disabled={soldOut}
                onClick={() => onSelectFecha(d)}
                className={`rounded-lg border px-2.5 py-2.5 text-left transition-colors ${
                  selected
                    ? "bg-[#0B2545] text-white border-[#0B2545]"
                    : soldOut
                    ? "bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed"
                    : "bg-white text-slate-800 border-slate-200 hover:border-[#163A63] hover:bg-blue-50/40"
                }`}
              >
                <p className={`text-[10px] uppercase tracking-wide font-semibold ${selected ? "text-white/70" : "text-slate-500"}`}>
                  {dayLabel}
                </p>
                <p className="text-sm font-semibold mt-0.5">{short}</p>
                <p className={`text-[11px] mt-1 ${selected ? "text-white/80" : soldOut ? "text-[#C8102E]" : "text-emerald-700"}`}>
                  {soldOut ? "Sin cupos" : `${remaining}/${total} cupos`}
                </p>
              </button>
            );
          })}
        </div>
        {fecha && !isBusinessDay(new Date(fecha + "T00:00:00")) && (
          <p className="mt-2 text-xs text-[#C8102E]">La fecha seleccionada no es hábil.</p>
        )}
      </div>

      <div>
        <h4 className="text-sm font-semibold text-[#0B2545] mb-2 flex items-center gap-2">
          <Clock className="size-4" />
          2. Seleccione jornada
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(Object.keys(JORNADAS) as JornadaKey[]).map((key) => {
            const j = JORNADAS[key];
            const used = fecha ? (cupos[fecha]?.[key] ?? 0) : 0;
            const available = Math.max(0, j.cupos - used);
            const disabled = !fecha || available <= 0;
            const selected = jornada === key;
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => onSelectJornada(key)}
                className={`rounded-xl border px-4 py-4 text-left transition-all ${
                  selected
                    ? "border-[#0B2545] bg-[#0B2545] text-white"
                    : disabled
                    ? "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                    : "border-slate-200 bg-white hover:border-[#163A63] hover:bg-blue-50/30"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className={`text-base font-semibold ${selected ? "text-white" : "text-slate-800"}`}>{j.label}</p>
                    <p className={`text-sm mt-0.5 ${selected ? "text-white/80" : "text-slate-600"}`}>{j.horario}</p>
                  </div>
                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                    selected
                      ? "bg-white/15 text-white"
                      : available > 0
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-red-50 text-[#C8102E] border border-red-200"
                  }`}>
                    {available} / {j.cupos} cupos
                  </span>
                </div>
                <div className="mt-3">
                  <div className={`h-1.5 rounded-full overflow-hidden ${selected ? "bg-white/20" : "bg-slate-100"}`}>
                    <div
                      className={`h-full rounded-full ${selected ? "bg-[#D4A017]" : available > 0 ? "bg-emerald-500" : "bg-red-400"}`}
                      style={{ width: `${j.cupos === 0 ? 0 : (available / j.cupos) * 100}%` }}
                    />
                  </div>
                  <p className={`text-[11px] mt-1.5 ${selected ? "text-white/75" : "text-slate-500"}`}>
                    {!fecha ? "Seleccione una fecha primero" : available > 0 ? `${available} cupos disponibles` : "Sin cupos disponibles"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-[#0B2545] mb-2 flex items-center gap-2">
          <Clock className="size-4" />
          3. Seleccione hora
        </h4>
        {!fecha || !jornada ? (
          <p className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            Seleccione una fecha y una jornada para ver los horarios disponibles.
          </p>
        ) : loadingSlots ? (
          <p className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            Cargando horarios disponibles...
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
              <p className="text-xs text-slate-500">
                Horarios de la jornada {JORNADAS[jornada].label.toLowerCase()} ({JORNADAS[jornada].horario}).
              </p>
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${cuposDisponibles > 0 ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-[#C8102E] border-red-200"}`}>
                {cuposDisponibles} de {cuposTotal} cupos disponibles
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {slots.map((s) => {
                const taken = bookedHours.includes(s);
                const selected = hora === s;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={taken}
                    onClick={() => onSelectHora(s)}
                    className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                      selected
                        ? "bg-[#0B2545] text-white border-[#0B2545]"
                        : taken
                        ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through"
                        : "bg-white text-slate-800 border-slate-200 hover:border-[#163A63] hover:bg-blue-50/40"
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            {slots.every((s) => bookedHours.includes(s)) && (
              <p className="mt-3 text-sm text-[#C8102E] flex items-center gap-2">
                <CircleAlert className="size-4" />
                No quedan horas disponibles en esta jornada. Seleccione otra jornada o fecha.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}


function StepPago({
  tramite,
  monto,
  metodoPago,
  bancoId,
  onSelectMetodo,
  onSelectBanco,
  processing,
}: {
  tramite: Tramite;
  monto: number;
  metodoPago: MetodoPago | "";
  bancoId: string;
  onSelectMetodo: (m: MetodoPago) => void;
  onSelectBanco: (id: string) => void;
  processing: boolean;
}) {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#0B2545]/15 bg-[#0B2545]/[0.03] px-5 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Valor del trámite</p>
          <p className="text-2xl font-bold text-[#0B2545] mt-1">{formatCLP(monto)}</p>
          <p className="text-sm text-slate-600 mt-1">{tramite} · Derechos municipales</p>
        </div>
        <div className="text-xs text-slate-500 sm:text-right max-w-xs">
          <p>Monto calculado automáticamente según el tipo de trámite seleccionado.</p>
          <p className="mt-1">Valores referenciales para demostración.</p>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-[#0B2545] mb-3">Seleccione medio de pago</h4>
        <div className="space-y-3">
          {METODOS_PAGO.map((m) => {
            const active = metodoPago === m.id;
            const Icon = m.id === "transferencia" ? Landmark : m.id === "webpay" ? CreditCard : Wallet;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMetodo(m.id)}
                className={`w-full text-left rounded-xl border px-4 py-4 transition-all ${
                  active ? "border-[#0B2545] bg-[#0B2545]/[0.03] ring-2 ring-[#0B2545]/15" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`size-10 rounded-lg flex items-center justify-center shrink-0 ${active ? "bg-[#0B2545] text-white" : "bg-slate-100 text-slate-600"}`}>
                    <Icon className="size-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className={`font-semibold text-sm ${active ? "text-[#0B2545]" : "text-slate-800"}`}>{m.label}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{m.description}</p>
                      </div>
                      <span className={`inline-flex items-center justify-center size-5 rounded-full border shrink-0 mt-0.5 ${active ? "border-[#0B2545] bg-[#0B2545]" : "border-slate-300 bg-white"}`}>
                        {active && <span className="size-2 rounded-full bg-white" />}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {metodoPago === "transferencia" && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
            <div>
              <h4 className="text-sm font-semibold text-[#0B2545]">Seleccione su banco</h4>
              <p className="text-xs text-slate-500 mt-0.5">Transferencia electrónica directa (integración preparada para Khipu / Fintoc).</p>
            </div>
            <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-1 rounded bg-amber-100 text-amber-800 border border-amber-200">Modo sandbox</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {BANCOS_CHILE.map((b) => {
              const active = bancoId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBanco(b.id)}
                  className={`rounded-lg border px-3 py-3 text-left transition-all ${
                    active ? "border-[#0B2545] bg-white ring-2 ring-[#0B2545]/15 shadow-sm" : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="size-8 rounded-md flex items-center justify-center text-white text-[10px] font-bold shrink-0" style={{ backgroundColor: b.color }}>
                      {b.corto.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-xs font-semibold truncate ${active ? "text-[#0B2545]" : "text-slate-800"}`}>{b.nombre}</span>
                      <span className="block text-[10px] text-slate-500 truncate">{b.tipo}</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Al confirmar, se simulará la conexión segura con su banco y se generará un comprobante de pago.
          </p>
        </div>
      )}

      {metodoPago === "webpay" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start gap-4">
            <div className="size-12 rounded-xl bg-[#6d2077] text-white flex items-center justify-center shrink-0 font-bold text-sm">
              WP
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-semibold text-[#0B2545]">Transbank Webpay Plus</h4>
                <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">Sandbox</span>
              </div>
              <p className="text-sm text-slate-600 mt-1">
                Paga con tarjeta de débito (Redcompra) o crédito (Visa, Mastercard, American Express, entre otras).
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {["Redcompra", "Visa", "Mastercard", "Amex", "Prepago"].map((t) => (
                  <span key={t} className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">{t}</span>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Serás redirigido al formulario seguro de Webpay (simulado) al confirmar la reserva.
              </p>
            </div>
          </div>
        </div>
      )}

      {metodoPago === "caja" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <Wallet className="size-5 text-amber-700 mt-0.5 shrink-0" />
            <div>
              <h4 className="text-sm font-semibold text-amber-900">Pago presencial en Caja Municipal</h4>
              <p className="text-sm text-amber-900/90 mt-1">
                Tu reserva quedará registrada en estado <span className="font-semibold">&quot;Pendiente de pago en caja&quot;</span>. Deberás pagar el valor de {formatCLP(monto)} en la caja municipal antes de tu atención.
              </p>
              <ul className="mt-2 text-xs text-amber-900/80 list-disc pl-5 space-y-1">
                <li>Caja Municipal: Av. Saavedra N° 465, Lebu.</li>
                <li>Horario de caja: Lunes a Viernes 08:30 - 13:30 hrs.</li>
                <li>Presenta tu folio de reserva al momento de pagar.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {processing && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-5 py-4 flex items-center gap-4">
          <div className="size-10 rounded-full border-2 border-blue-200 border-t-[#0B2545] animate-spin shrink-0" />
          <div>
            <p className="text-sm font-semibold text-blue-950">Procesando pago seguro...</p>
            <p className="text-xs text-blue-800 mt-0.5">
              {metodoPago === "webpay" ? "Conectando con Transbank Webpay Plus (sandbox)..." : "Conectando con su banco (sandbox)..."} No cierre esta ventana.
            </p>
          </div>
        </div>
      )}

      <p className="text-xs text-slate-500">
        * Este es un entorno de demostración. No se realizan cargos reales. La integración productiva se realiza mediante Khipu/Fintoc (transferencias) o Transbank Webpay Plus (tarjetas).
      </p>
    </div>
  );
}

function ConsultaReservaView({ onShowComprobante }: { onShowComprobante: (b: BookingRecord) => void }) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<BookingRecord[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setNotice(""); setResults(null);
    const raw = query.trim();
    if (!raw) { setError("Ingrese su RUT o el código de folio."); return; }
    setLoading(true);
    try {
      const isFolio = /lebu/i.test(raw) || /^demo-/i.test(raw);
      if (isFolio) {
        const b = await findBookingByFolio(raw.toUpperCase());
        setResults(b ? [b] : []);
      } else {
        const formatted = formatRut(raw);
        if (!isValidRut(formatted)) { setError("RUT inválido. Verifique el dígito verificador."); setLoading(false); return; }
        const list = await findBookingsByRut(rutToDb(formatted));
        setResults(list);
      }
    } catch {
      setError("No se pudo realizar la consulta. Intente nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  async function anular(id: string) {
    if (!confirm("¿Confirma que desea anular esta reserva? El cupo quedará liberado.")) return;
    const r = await cancelBooking(id);
    if (!r.ok) { setError(r.error); return; }
    setResults((prev) => prev ? prev.map((b) => b.id === id ? { ...b, estado: "cancelada" } : b) : prev);
    setNotice("Reserva anulada correctamente. El cupo fue liberado.");
  }

  function estadoAnalisisLabel(b: BookingRecord) {
    if (b.analisis_estado === "aprobado") return "Aprobada";
    if (b.analisis_estado === "observado") return "Observada";
    return "Pendiente";
  }
  function estadoAnalisisTone(b: BookingRecord) {
    if (b.analisis_estado === "aprobado") return "bg-emerald-50 text-emerald-800 border-emerald-200";
    if (b.analisis_estado === "observado") return "bg-red-50 text-[#A50D25] border-red-200";
    return "bg-slate-100 text-slate-600 border-slate-200";
  }
  function pagoLabel(b: BookingRecord) {
    if (b.pago_estado === "pagado") return "Pagado";
    if (b.pago_estado === "pendiente_caja") return "Pendiente en caja";
    return "Pendiente";
  }
  function pagoTone(b: BookingRecord) {
    if (b.pago_estado === "pagado") return "bg-emerald-50 text-emerald-800 border-emerald-200";
    if (b.pago_estado === "pendiente_caja") return "bg-amber-50 text-amber-800 border-amber-200";
    return "bg-slate-100 text-slate-600 border-slate-200";
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 sm:px-7 py-5 border-b border-slate-200 bg-slate-50/70">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#163A63]">Portal ciudadano</p>
        <h2 className="text-xl font-semibold text-[#0B2545] mt-1">Consultar / Anular mi Hora</h2>
        <p className="text-sm text-slate-600 mt-1">Ingrese su RUT o su código de folio para revisar el estado de su reserva.</p>
      </div>
      <div className="px-5 sm:px-7 py-6 space-y-5">
        <form onSubmit={buscar} className="flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1">
            <label className="block text-sm font-medium text-slate-700 mb-1.5">RUT o Código de Folio</label>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="12.345.678-9 o LEBU-2026-XXXXXX" className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63]" />
          </div>
          <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B2545] text-white px-5 py-2.5 text-sm font-medium hover:bg-[#163A63] disabled:opacity-60">
            <Search className="size-4" /> {loading ? "Buscando..." : "Buscar"}
          </button>
        </form>
        {error && <p className="text-sm text-[#C8102E] flex items-center gap-2"><CircleAlert className="size-4" />{error}</p>}
        {notice && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">{notice}</p>}
        {results && results.length === 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">No se encontraron reservas asociadas a los datos ingresados.</div>
        )}
        {results && results.length > 0 && (
          <div className="space-y-4">
            {results.map((b) => (
              <div key={b.id} className={`rounded-xl border ${b.estado === "cancelada" ? "border-slate-200 bg-slate-50" : "border-slate-200 bg-white"} overflow-hidden`}>
                <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500">Folio</p>
                    <p className="font-mono font-semibold text-[#0B2545]">{b.folio}</p>
                    <p className="text-sm text-slate-700 mt-1">{b.nombre} · <span className="font-mono text-xs">{b.rut}</span></p>
                  </div>
                  <div>
                    {b.estado === "cancelada" ? (
                      <span className="inline-flex rounded-full px-2.5 py-1 text-xs font-semibold bg-slate-200 text-slate-700 border border-slate-300">Reserva anulada</span>
                    ) : (
                      <span className="inline-flex rounded-full px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">Reserva confirmada</span>
                    )}
                  </div>
                </div>
                <div className="px-4 sm:px-5 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#163A63] uppercase tracking-wider">Estado del flujo</p>
                    <div className="flex justify-between gap-3"><span className="text-slate-500">1. Solicitud</span><span className="font-medium text-slate-800">Recibida</span></div>
                    <div className="flex justify-between gap-3 items-center"><span className="text-slate-500">2. Analiza (documentos)</span><span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold border ${estadoAnalisisTone(b)}`}>{estadoAnalisisLabel(b)}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-slate-500">3. Prueba</span><span className="font-medium text-slate-800">{b.requiere_prueba ? "Con prueba (teórico/práctico)" : "Sin prueba"}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-slate-500">4. Box asignado</span><span className="font-medium text-slate-800 text-right">{b.doctor}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-slate-500">5. Fecha y jornada</span><span className="font-medium text-slate-800 text-right">{formatDateLong(b.fecha)} · {JORNADAS[b.jornada]?.label} · {b.hora} hrs</span></div>
                    <div className="flex justify-between gap-3 items-center"><span className="text-slate-500">6. Estado de pago</span><span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold border ${pagoTone(b)}`}>{pagoLabel(b)}</span></div>
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#163A63] uppercase tracking-wider">Detalle</p>
                    <div className="flex justify-between gap-3"><span className="text-slate-500">Trámite</span><span className="font-medium text-slate-800 text-right">{b.tramite}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-slate-500">Clase</span><span className="font-medium text-slate-800">Clase {b.clase}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-slate-500">Sector</span><span className="font-medium text-slate-800">{b.sector}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-slate-500">Monto</span><span className="font-medium text-slate-800">{formatCLP(b.monto_clp)}</span></div>
                    {b.analisis_observacion && (
                      <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <p className="font-semibold mb-0.5">Comentario del funcionario municipal</p>
                        <p>{b.analisis_observacion}</p>
                      </div>
                    )}
                  </div>
                </div>
                <div className="px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex flex-wrap gap-2">
                  <button type="button" onClick={() => onShowComprobante(b)} className="inline-flex items-center gap-2 rounded-lg border border-[#0B2545] text-[#0B2545] px-3 py-2 text-xs font-medium hover:bg-[#0B2545]/5">
                    <QrCode className="size-4" /> Ver / Imprimir Comprobante QR
                  </button>
                  {b.estado !== "cancelada" && (
                    <button type="button" onClick={() => anular(b.id)} className="inline-flex items-center gap-2 rounded-lg border border-red-200 text-[#A50D25] px-3 py-2 text-xs font-medium hover:bg-red-50">
                      Anular Reserva
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ConfirmationView({
  booking,
  onNew,
  notice,
  emailStatus,
  emailStatusMsg,
}: {
  booking: BookingRecord;
  onNew: () => void;
  notice: string;
  emailStatus: "idle" | "sending" | "sent" | "error";
  emailStatusMsg: string;
}) {
  const jornadaLabel = booking.jornada === "manana" ? "Mañana (08:30 - 13:00 hrs)" : "Tarde (14:30 - 17:00 hrs)";
  const isPaid = booking.pago_estado === "pagado";
  const isCaja = booking.pago_estado === "pendiente_caja";
  const qrValue = [
    "COMPROBANTE RESERVA LEBU",
    `Folio: ${booking.folio}`,
    `RUT: ${booking.rut}`,
    `Nombre: ${booking.nombre}`,
    `Trámite: ${booking.tramite}`,
    `Fecha: ${booking.fecha}`,
    `Hora: ${booking.hora}`,
    `Jornada: ${booking.jornada === "manana" ? "Mañana" : "Tarde"}`,
    `Pago: ${isPaid ? "Pagado" : "Pendiente en caja"}`,
    `Monto: ${formatCLP(booking.monto_clp)}`,
    `Operación: ${booking.codigo_operacion || "PENDIENTE"}`,
    "Dirección de Tránsito - Municipalidad de Lebu",
  ].join("\n");

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden print:shadow-none">
        <div className="bg-[#0B2545] text-white px-6 py-5 border-b-4 border-[#D4A017]">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <LebuBrand variant="dark" size="sm" showSubtitle={true} />
            <div className="sm:text-right">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#D4A017] font-semibold">Comprobante oficial de reserva</p>
              <p className="text-sm text-white/80 mt-1">Licencias de Conducir</p>
            </div>
          </div>
        </div>

        <div className={`px-6 py-4 flex items-start gap-4 border-b ${isPaid ? "bg-emerald-50 border-emerald-200 text-emerald-950" : "bg-amber-50 border-amber-200 text-amber-950"}`}>
          <div className={`size-11 rounded-full flex items-center justify-center shrink-0 ${isPaid ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
            {isPaid ? <CheckCircle2 className="size-6" /> : <Receipt className="size-6" />}
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-[#0B2545]">{isPaid ? "Pago confirmado y hora agendada" : "Reserva agendada · Pendiente de pago en caja"}</h2>
            <p className="text-sm mt-1 text-slate-700">
              Dirección de Tránsito y Transporte Público · Ilustre Municipalidad de Lebu
            </p>
          </div>
        </div>

        {notice && (
          <div className={`px-6 py-3 text-sm border-b ${isPaid ? "bg-emerald-50 text-emerald-900 border-emerald-100" : "bg-amber-50 text-amber-900 border-amber-100"}`}>
            {notice}
          </div>
        )}

        <div className={`px-6 py-3 text-sm border-b flex items-start gap-2.5 ${
          emailStatus === "sent"
            ? "bg-emerald-50 text-emerald-900 border-emerald-100"
            : emailStatus === "error"
            ? "bg-red-50 text-red-900 border-red-100"
            : "bg-slate-50 text-slate-700 border-slate-200"
        }`}>
          {emailStatus === "sending" ? (
            <span className="mt-0.5 inline-block size-4 rounded-full border-2 border-slate-300 border-t-[#0B2545] animate-spin shrink-0" />
          ) : emailStatus === "sent" ? (
            <CheckCircle2 className="size-4 mt-0.5 text-emerald-700 shrink-0" />
          ) : emailStatus === "error" ? (
            <CircleAlert className="size-4 mt-0.5 text-red-700 shrink-0" />
          ) : (
            <Mail className="size-4 mt-0.5 text-slate-500 shrink-0" />
          )}
          <p>
            {emailStatus === "sending" && "Enviando comprobante al correo del solicitante…"}
            {emailStatus === "sent" && emailStatusMsg}
            {emailStatus === "error" && (
              <>
                <span className="font-medium">No se pudo enviar el correo: </span>
                {emailStatusMsg || "error desconocido."}{" "}
                <span className="text-red-800/90">Puede imprimir o guardar el comprobante desde esta pantalla.</span>
              </>
            )}
            {emailStatus === "idle" && "Preparando envío del comprobante por correo…"}
          </p>
        </div>

        <div className="px-6 py-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
            <Detail label="Folio único" value={booking.folio} mono />
            <Detail label="Estado de pago" value={isPaid ? "Pagado" : isCaja ? "Pendiente de pago en caja" : "Pendiente"} />
            <Detail label="Nombre" value={booking.nombre} />
            <Detail label="RUT" value={booking.rut} />
            <Detail label="Trámite" value={booking.tramite} />
            <Detail label="Clase" value={booking.clase} />
            <Detail label="Fecha" value={formatDateLong(booking.fecha)} />
            <Detail label="Hora" value={`${booking.hora} hrs`} />
            <Detail label="Jornada" value={jornadaLabel} />
            <Detail label="Box / Evaluación" value={booking.doctor} />
            <Detail label="Valor pagado" value={formatCLP(booking.monto_clp)} />
            <Detail label="Medio de pago" value={
              booking.metodo_pago === "transferencia" ? `Transferencia - ${booking.banco}`
              : booking.metodo_pago === "webpay" ? "Tarjeta (Webpay Plus)"
              : "Caja Municipal"
            } />
            {booking.codigo_operacion && <Detail label="N° de operación" value={booking.codigo_operacion} mono />}
            <Detail label="Correo" value={booking.correo} />
            <Detail label="Teléfono" value={booking.telefono} />
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-slate-200 bg-slate-50 px-5 py-5">
            <div className="bg-white p-2 rounded-lg border border-slate-200 shadow-sm shrink-0">
              <QRCodeCanvas value={qrValue} size={112} includeMargin level="M" fgColor="#0B2545" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0B2545] flex items-center gap-2">
                <QrCode className="size-4" />
                Código QR de validación
              </p>
              <p className="text-sm text-slate-600 mt-1">
                Presente este comprobante (físico o digital) el día de su atención. El código QR permite al funcionario municipal verificar su folio y datos de la reserva.
              </p>
              <p className="text-xs text-slate-500 mt-2 font-mono">FOLIO: {booking.folio}</p>
              {isCaja && (
                <p className="text-xs text-amber-800 mt-1 font-medium">
                  El QR se activa con el pago en caja. Recuerde cancelar {formatCLP(booking.monto_clp)} antes de su atención.
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 rounded-lg border border-blue-100 bg-blue-50/70 px-4 py-4 text-sm text-blue-950">
            <p className="font-semibold mb-2 flex items-center gap-2">
              <Info className="size-4 text-blue-700" />
              Indicaciones para el día de su atención
            </p>
            <ul className="list-disc pl-5 space-y-1 text-blue-900/90">
              <li>Preséntese 10 minutos antes de la hora agendada con este comprobante.</li>
              <li>Debe portar su cédula de identidad y todos los documentos originales exigidos.</li>
              <li>La reserva está sujeta a aprobación del análisis documental municipal (Paso 2).</li>
              <li>Si no puede asistir, comuníquese con la Dirección de Tránsito para liberar su cupo.</li>
            </ul>
          </div>

          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-sm">
            <p className="font-medium text-slate-800 mb-2">Documentos a presentar</p>
            <ul className="space-y-1.5">
              {booking.documentos.map((d, i) => (
                <li key={i} className="flex items-start gap-2 text-slate-700">
                  <CheckCircle2 className="size-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row gap-3 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              <Printer className="size-4" />
              Imprimir / Guardar PDF
            </button>
            <button
              type="button"
              onClick={onNew}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-medium hover:bg-[#163A63]"
            >
              Agendar otra hora
            </button>
            <button
              type="button"
              onClick={onNew}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-700 text-sm font-medium hover:bg-slate-100"
            >
              Agendar otra hora / Volver al inicio
            </button>
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-500 mt-4 text-center print:hidden">
        Comprobante generado el {new Date(booking.created_at).toLocaleString("es-CL")}. Pago {isPaid ? "registrado en modo sandbox" : "pendiente en caja"}. Respaldo {isSupabaseConfigured ? "en base de datos municipal" : "local (modo demostración)"}.
      </p>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-slate-500 font-medium">{label}</p>
      <p className={`mt-1 text-slate-900 ${mono ? "font-mono text-base font-semibold text-[#0B2545]" : "font-medium"}`}>{value}</p>
    </div>
  );
}
