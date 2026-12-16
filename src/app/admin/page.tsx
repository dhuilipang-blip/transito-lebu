"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock,
  Download,
  KeyRound,
  LogOut,
  Search,
  ShieldCheck,
  Stethoscope,
  Users,
  Wallet,
  Filter,
  ArrowLeft,
} from "lucide-react";
import LebuBrand from "@/components/LebuBrand";
import { listBookings, updateBooking, seedBookings, type BookingRecord, type AnalysisStatus } from "@/lib/bookings";
import { JORNADAS, DOCTORES, formatCLP, tramiteRequierePrueba, type Tramite } from "@/lib/constants";
import { toISODate, formatDateLong, isBusinessDay } from "@/lib/dates";
import { isSupabaseConfigured } from "@/lib/supabase";

const CLAVE_DEMO = "lebu2026";
const ADMIN_KEY = "transito-lebu-admin-auth";

type FiltroJornada = "todas" | "manana" | "tarde";
type FiltroAnalisis = "todos" | AnalysisStatus;

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [clave, setClave] = useState("");
  const [claveError, setClaveError] = useState("");
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [filtroFecha, setFiltroFecha] = useState("");
  const [filtroJornada, setFiltroJornada] = useState<FiltroJornada>("todas");
  const [filtroAnalisis, setFiltroAnalisis] = useState<FiltroAnalisis>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [selected, setSelected] = useState<BookingRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const [todayIso, setTodayIso] = useState("");
  // Session
  useEffect(() => {
    void Promise.resolve().then(() => {
      // Por defecto mostrar todas las reservas (sin filtrar por fecha).
      setFiltroFecha("");
      setTodayIso(toISODate(new Date()));
      if (typeof window !== "undefined" && window.sessionStorage.getItem(ADMIN_KEY) === "1") {
        setAuthed(true);
      }
    });
  }, []);

  async function cargar() {
    setLoading(true);
    const data = await listBookings();
    setBookings(data);
    setLoading(false);
  }

  async function cargarDemo() {
    setLoading(true);
    setNotice("");
    const existing = await listBookings();
    const demoFolios = new Set(["LEBU-DEMO-001","LEBU-DEMO-002","LEBU-DEMO-003","LEBU-DEMO-004","LEBU-DEMO-005","LEBU-DEMO-006","LEBU-DEMO-007","LEBU-DEMO-008"]);
    const already = existing.filter((b) => demoFolios.has(b.folio)).length;
    if (already >= 8) {
      setBookings(existing);
      setLoading(false);
      setNotice("Las 8 reservas demo ya están cargadas.");
      return;
    }
    // Fechas hábiles desde hoy para que aparezcan en agenda.
    const today = new Date();
    const dates: string[] = [];
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    for (let i = 0; dates.length < 4 && i < 20; i++) {
      const d = new Date(cursor);
      d.setDate(cursor.getDate() + i);
      if (isBusinessDay(d)) dates.push(toISODate(d));
    }
    while (dates.length < 4) {
      const last = new Date((dates[dates.length - 1] || toISODate(cursor)) + "T12:00:00");
      last.setDate(last.getDate() + 1);
      dates.push(toISODate(last));
    }
    const [d1, d2, d3, d4] = dates;
    const now = new Date().toISOString();
    const demos: BookingRecord[] = [
      { id:"demo-LEBU-DEMO-001", created_at: now, folio:"LEBU-DEMO-001", rut:"12.345.678-5", nombre:"Juan Andrés Pérez González", telefono:"+56 9 8765 4321", correo:"juan.perez@gmail.com", sector:"Lebu Centro", tramite:"Renovación", clase:"Clase B", requiere_prueba:false, fecha:d1, jornada:"manana", hora:"09:00", doctor:"Box 1 (Sin examen práctico)", documentos:["cedula","residencia","multas","licencia_anterior"], estado:"confirmada", monto_clp:26200, metodo_pago:"transferencia", banco:"BancoEstado", codigo_operacion:"OP-10010010", pago_estado:"pagado", pagado_at:now, analisis_estado:"aprobado", analisis_observacion:"", analisis_por:"Mesa de entradas", analisis_at:now },
      { id:"demo-LEBU-DEMO-002", created_at: now, folio:"LEBU-DEMO-002", rut:"9.876.543-3", nombre:"Carlos Alberto Muñoz Herrera", telefono:"+56 9 7654 3210", correo:"carlos.munoz@hotmail.com", sector:"Pehuén", tramite:"Primera Licencia", clase:"Clase B", requiere_prueba:true, fecha:d1, jornada:"manana", hora:"09:30", doctor:"Dr. Eduardo Cid Fernández", documentos:["cedula","residencia","multas","basica"], estado:"confirmada", monto_clp:36100, metodo_pago:"webpay", banco:"Webpay Plus (Tarjeta)", codigo_operacion:"OP-10010011", pago_estado:"pagado", pagado_at:now, analisis_estado:"aprobado", analisis_observacion:"", analisis_por:"Mesa de entradas", analisis_at:now },
      { id:"demo-LEBU-DEMO-003", created_at: now, folio:"LEBU-DEMO-003", rut:"15.345.678-K", nombre:"María Fernanda Riquelme Soto", telefono:"+56 9 5432 1876", correo:"maria.riquelme@outlook.cl", sector:"Santa Rosa", tramite:"Duplicado", clase:"Clase B", requiere_prueba:false, fecha:d1, jornada:"tarde", hora:"15:00", doctor:"Box 2 (Sin examen práctico)", documentos:["cedula","residencia","multas","denuncia"], estado:"confirmada", monto_clp:14800, metodo_pago:"caja", banco:"Caja Municipal Lebu", codigo_operacion:"CAJA-10010012", pago_estado:"pagado", pagado_at:now, analisis_estado:"aprobado", analisis_observacion:"", analisis_por:"Caja Municipal", analisis_at:now },
      { id:"demo-LEBU-DEMO-004", created_at: now, folio:"LEBU-DEMO-004", rut:"7.654.321-6", nombre:"Ana Luisa Contreras Vidal", telefono:"+56 9 9123 4567", correo:"ana.contreras@gmail.com", sector:"Bocalebu", tramite:"Renovación", clase:"Clase C", requiere_prueba:false, fecha:d2, jornada:"manana", hora:"10:00", doctor:"Box 1 (Sin examen práctico)", documentos:["cedula","residencia","multas"], estado:"confirmada", monto_clp:26200, metodo_pago:"transferencia", banco:"BancoEstado", codigo_operacion:"OP-10010013", pago_estado:"pendiente", pagado_at:"", analisis_estado:"pendiente", analisis_observacion:"", analisis_por:"", analisis_at:"" },
      { id:"demo-LEBU-DEMO-005", created_at: now, folio:"LEBU-DEMO-005", rut:"18.234.567-4", nombre:"Pedro José Medina Lagos", telefono:"+56 9 3344 5566", correo:"pedro.medina@gmail.com", sector:"Isla Mocha", tramite:"Primera Licencia", clase:"Clase A1", requiere_prueba:true, fecha:d2, jornada:"tarde", hora:"15:30", doctor:"Dra. Carolina López Riquelme", documentos:["cedula","residencia","multas","basica","curso"], estado:"confirmada", monto_clp:36100, metodo_pago:"transferencia", banco:"Banco de Chile", codigo_operacion:"OP-10010014", pago_estado:"pendiente", pagado_at:"", analisis_estado:"pendiente", analisis_observacion:"", analisis_por:"", analisis_at:"" },
      { id:"demo-LEBU-DEMO-006", created_at: now, folio:"LEBU-DEMO-006", rut:"16.789.012-3", nombre:"Rosa Elena Sanhueza Parra", telefono:"+56 9 7788 9900", correo:"rosa.sanhueza@yahoo.cl", sector:"Lebu Centro", tramite:"Extensión de Clase", clase:"Clase D", requiere_prueba:true, fecha:d3, jornada:"manana", hora:"11:00", doctor:"Dr. Patricio Herrera Silva", documentos:["cedula","residencia","multas","licencia_anterior"], estado:"confirmada", monto_clp:36100, metodo_pago:"webpay", banco:"Webpay Plus (Tarjeta)", codigo_operacion:"OP-10010015", pago_estado:"pendiente_caja", pagado_at:"", analisis_estado:"pendiente", analisis_observacion:"", analisis_por:"", analisis_at:"" },
      { id:"demo-LEBU-DEMO-007", created_at: now, folio:"LEBU-DEMO-007", rut:"14.567.890-2", nombre:"Luis Humberto Cea Vergara", telefono:"+56 9 2233 4455", correo:"luis.cea@gmail.com", sector:"Santa Rosa", tramite:"Renovación", clase:"Clase B", requiere_prueba:false, fecha:d3, jornada:"tarde", hora:"16:00", doctor:"Box 3 (Sin examen práctico)", documentos:["cedula","residencia"], estado:"confirmada", monto_clp:26200, metodo_pago:"transferencia", banco:"Banco Santander", codigo_operacion:"OP-10010016", pago_estado:"pendiente_caja", pagado_at:"", analisis_estado:"observado", analisis_observacion:"Falta adjuntar certificado de multas vigente (Ley 18.287). Debe presentarlo antes de la atención.", analisis_por:"Mesa de entradas", analisis_at:now },
      { id:"demo-LEBU-DEMO-008", created_at: now, folio:"LEBU-DEMO-008", rut:"10.234.567-8", nombre:"Carmen Gloria Jara Pino", telefono:"+56 9 6677 8899", correo:"carmen.jara@gmail.com", sector:"Pehuén", tramite:"Duplicado", clase:"Clase B", requiere_prueba:false, fecha:d4, jornada:"manana", hora:"08:30", doctor:"Box 1 (Sin examen práctico)", documentos:["cedula","residencia","multas","denuncia"], estado:"confirmada", monto_clp:14800, metodo_pago:"caja", banco:"Caja Municipal Lebu", codigo_operacion:"", pago_estado:"pendiente_caja", pagado_at:"", analisis_estado:"pendiente", analisis_observacion:"", analisis_por:"", analisis_at:"" },
    ];

    // Inserta en Supabase (upsert por folio) o en respaldo local, luego recarga desde la fuente.
    const seed = await seedBookings(demos);
    if (!seed.ok) {
      setLoading(false);
      setNotice(`ERROR_SUPABASE::${seed.error}`);
      return;
    }
    const final = await listBookings();
    setBookings(final);
    setLoading(false);
    const demoCount = final.filter((b) => demoFolios.has(b.folio)).length;
    setNotice(`${demoCount} reservas demo cargadas para la presentación.${isSupabaseConfigured ? " (sincronizadas en Supabase)" : " (respaldo local)"}`);
  }

  useEffect(() => {
    if (authed) {
      void Promise.resolve().then(() => cargar());
    }
  }, [authed]);

  function login(e: React.FormEvent) {
    e.preventDefault();
    if (clave === CLAVE_DEMO) {
      if (typeof window !== "undefined") window.sessionStorage.setItem(ADMIN_KEY, "1");
      setAuthed(true);
      setClaveError("");
    } else {
      setClaveError("Clave institucional incorrecta.");
    }
  }

  function logout() {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(ADMIN_KEY);
    setAuthed(false);
    setSelected(null);
  }

  const filtered = useMemo(() => {
    const normalize = (v: string) => v.toLowerCase().replace(/[.\s-]/g, "");
    const q = normalize(busqueda.trim());
    const items = bookings.filter((b) => {
      if (filtroFecha && b.fecha !== filtroFecha) return false;
      if (filtroJornada !== "todas" && b.jornada !== filtroJornada) return false;
      if (filtroAnalisis !== "todos" && b.analisis_estado !== filtroAnalisis) return false;
      if (q) {
        const rut = normalize(b.rut);
        const folio = normalize(b.folio);
        if (!rut.includes(q) && !folio.includes(q)) return false;
      }
      return true;
    });
    // Sin filtro de fecha: mostrar activas primero y por fecha más próxima.
    if (!filtroFecha) {
      const baseIso = todayIso || "9999-12-31";
      items.sort((a, b) => {
        if (a.estado !== b.estado) return a.estado === "confirmada" ? -1 : 1;
        const da = Math.abs(new Date(a.fecha + "T12:00:00").getTime() - new Date(baseIso + "T12:00:00").getTime());
        const db = Math.abs(new Date(b.fecha + "T12:00:00").getTime() - new Date(baseIso + "T12:00:00").getTime());
        if (da !== db) return da - db;
        if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
        return (a.hora || "").localeCompare(b.hora || "");
      });
    }
    return items;
  }, [bookings, filtroFecha, filtroJornada, filtroAnalisis, busqueda, todayIso]);

  const today = filtroFecha || todayIso;
  const todayBookings = bookings.filter((b) => b.fecha === today && b.estado === "confirmada");
  const mananaCount = todayBookings.filter((b) => b.jornada === "manana").length;
  const tardeCount = todayBookings.filter((b) => b.jornada === "tarde").length;
  const recaudado = todayBookings.filter((b) => b.pago_estado === "pagado").reduce((s, b) => s + b.monto_clp, 0);
  const pendienteCaja = todayBookings.filter((b) => b.pago_estado === "pendiente_caja").length;

  function exportarCSV() {
    if (filtered.length === 0) return;
    const header = [
      "Folio", "Fecha", "Jornada", "Hora", "RUT", "Nombre", "Teléfono", "Correo",
      "Sector", "Trámite", "Clase", "Con prueba", "Box asignado", "Análisis",
      "Observación", "Monto CLP", "Medio de pago", "Banco", "N° operación", "Estado pago",
    ];
    const rows = filtered.map((b) => [
      b.folio,
      b.fecha,
      JORNADAS[b.jornada as "manana" | "tarde"]?.label ?? b.jornada,
      b.hora,
      b.rut,
      b.nombre,
      b.telefono,
      b.correo,
      b.sector,
      b.tramite,
      b.clase,
      b.requiere_prueba ? "SÍ" : "NO",
      b.doctor,
      b.analisis_estado,
      b.analisis_observacion,
      String(b.monto_clp),
      b.metodo_pago || "",
      b.banco,
      b.codigo_operacion,
      b.pago_estado,
    ]);
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [header, ...rows].map((r) => r.map(escape).join(";"));
    const content = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nomina-transito-lebu-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function guardarCambios(patch: Partial<BookingRecord>, mensaje: string) {
    if (!selected) return;
    setSaving(true);
    setNotice("");
    const result = await updateBooking(selected.id, patch);
    setSaving(false);
    if (result.ok) {
      setSelected(result.booking);
      setBookings((prev) => prev.map((b) => (b.id === result.booking.id ? result.booking : b)));
      setNotice(mensaje);
    } else {
      setNotice(result.error);
    }
  }

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B2545] px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="bg-[#071A33] text-white px-6 py-6 border-b-4 border-[#D4A017]">
            <LebuBrand variant="dark" size="sm" showSubtitle={false} />
            <div className="mt-4 flex items-center gap-2 text-[#D4A017]">
              <ShieldCheck className="size-5" />
              <p className="text-xs uppercase tracking-[0.16em] font-semibold">Acceso institucional</p>
            </div>
            <h1 className="text-lg font-semibold mt-2">Panel Municipal de Funcionarios</h1>
            <p className="text-xs text-white/70 mt-1">Dirección de Tránsito y Transporte Público</p>
          </div>
          <form onSubmit={login} className="px-6 py-7 space-y-5">
            <div>
              <label htmlFor="clave" className="block text-sm font-medium text-slate-700 mb-1.5">Clave institucional de demostración</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><KeyRound className="size-4" /></span>
                <input
                  id="clave"
                  type="password"
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  placeholder="Ingrese la clave"
                  className="w-full rounded-lg border border-slate-300 pl-10 pr-3 py-2.5 text-sm focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63] outline-none"
                  autoFocus
                />
              </div>
              {claveError && <p className="mt-2 text-xs text-[#C8102E] flex items-center gap-1"><CircleAlert className="size-3.5" />{claveError}</p>}
              <p className="mt-2 text-xs text-slate-500">Clave demo: <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono">lebu2026</code></p>
            </div>
            <button type="submit" className="w-full rounded-lg bg-[#0B2545] text-white py-2.5 text-sm font-medium hover:bg-[#163A63]">
              Ingresar al panel
            </button>
            <Link href="/" className="flex items-center justify-center gap-2 text-xs text-slate-500 hover:text-slate-800">
              <ArrowLeft className="size-3.5" /> Volver al portal ciudadano
            </Link>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full flex flex-col bg-slate-100">
      <div className="bg-[#071A33] text-white/80 text-xs">
        <div className="mx-auto max-w-7xl px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
          <span className="flex items-center gap-2"><Building2 className="size-3.5 text-[#D4A017]" /> Ilustre Municipalidad de Lebu · Dirección de Tránsito y Transporte Público</span>
          <div className="flex items-center gap-3">
            {!isSupabaseConfigured && <span className="text-amber-300">Modo respaldo local</span>}
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/10 hover:text-white">
              <ArrowLeft className="size-3" /> Portal Ciudadano
            </Link>
            <button onClick={logout} className="inline-flex items-center gap-1 hover:text-white"><LogOut className="size-3" /> Salir</button>
          </div>
        </div>
      </div>

      <header className="bg-[#0B2545] text-white border-b-4 border-[#D4A017]">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:py-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <LebuBrand variant="dark" size="md" />
          <div className="lg:text-right">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#D4A017] font-semibold">Panel interno · Funcionarios</p>
            <h1 className="text-xl sm:text-2xl font-semibold mt-1">Gestión de Reservas de Licencias</h1>
            <p className="text-sm text-white/75 mt-0.5">Agenda, análisis documental y pagos</p>
            <button type="button" onClick={cargarDemo} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-white/85 hover:bg-white/10">
              Cargar 8 Reservas Demo
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 space-y-6">
        {/* Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={CalendarDays} label="Reservas del día" value={String(todayBookings.length)} note={filtroFecha ? formatDateLong(filtroFecha) : "Hoy"} color="navy" />
          <StatCard icon={Clock} label="Cupos ocupados" value={`${mananaCount} / ${tardeCount}`} note="Mañana vs. Tarde" color="blue" />
          <StatCard icon={Wallet} label="Recaudación confirmada" value={formatCLP(recaudado)} note={`${pendienteCaja} pendiente(s) en caja`} color="green" />
          <StatCard icon={Users} label="Total en sistema" value={String(bookings.length)} note="Reservas registradas" color="slate" />
        </section>

        {notice && (() => {
          const isErr = notice.startsWith("ERROR_SUPABASE::");
          const msg = isErr ? notice.replace("ERROR_SUPABASE::", "") : notice;
          return (
            <div className={`rounded-lg border px-4 py-3 text-sm ${isErr ? "border-red-200 bg-red-50 text-red-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>
              {isErr ? <span className="font-semibold">Error al cargar demo: </span> : null}{msg}
            </div>
          );
        })()}

        {/* Filters */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-4">
            <Filter className="size-4 text-[#163A63]" />
            <h2 className="text-sm font-semibold text-[#0B2545]">Filtros de nómina</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Fecha <span className="text-slate-400 font-normal">(vacío = todas)</span></label>
              <input type="date" value={filtroFecha} onChange={(e) => setFiltroFecha(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Jornada</label>
              <select value={filtroJornada} onChange={(e) => setFiltroJornada(e.target.value as FiltroJornada)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63]">
                <option value="todas">Todas</option>
                <option value="manana">Mañana</option>
                <option value="tarde">Tarde</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Estado de análisis</label>
              <select value={filtroAnalisis} onChange={(e) => setFiltroAnalisis(e.target.value as FiltroAnalisis)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63]">
                <option value="todos">Todos</option>
                <option value="pendiente">Pendiente</option>
                <option value="aprobado">Aprobado</option>
                <option value="observado">Observado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Buscar RUT o folio</label>
              <div className="relative">
                <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="12.345.678-9 o LEBU-..." className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63]" />
              </div>
            </div>
          </div>
        </section>

        {/* Table */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm font-semibold text-[#0B2545]">Nómina de reservas</h2>
              <p className="text-xs text-slate-500 mt-0.5">{filtered.length} resultado(s) con los filtros actuales</p>
            </div>
            <button type="button" onClick={exportarCSV} disabled={filtered.length === 0} className="inline-flex items-center gap-2 rounded-lg border border-emerald-600 text-emerald-700 px-4 py-2 text-sm font-medium hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed">
              <Download className="size-4" /> Exportar Nómina del Día (CSV/Excel)
            </button>
          </div>

          {loading ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">Cargando reservas...</div>
          ) : filtered.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">No hay reservas para los filtros seleccionados.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[1050px]">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 font-semibold">Folio</th>
                    <th className="px-4 py-3 font-semibold">Fecha / Hora</th>
                    <th className="px-4 py-3 font-semibold">Titular</th>
                    <th className="px-4 py-3 font-semibold">Trámite</th>
                    <th className="px-4 py-3 font-semibold">Modalidad</th>
                    <th className="px-4 py-3 font-semibold">Análisis</th>
                    <th className="px-4 py-3 font-semibold">Pago</th>
                    <th className="px-4 py-3 font-semibold">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-[#0B2545]">{b.folio}</p>
                        <p className="text-[10px] text-slate-400">{b.sector}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{b.fecha}</p>
                        <p className="text-xs text-slate-500">{JORNADAS[b.jornada as "manana" | "tarde"]?.label} · {b.hora}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{b.nombre}</p>
                        <p className="text-xs text-slate-500 font-mono">{b.rut}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800">{b.tramite}</p>
                        <p className="text-xs text-slate-500">Clase {b.clase}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-2 py-1 text-[11px] font-semibold ${b.requiere_prueba ? "bg-amber-50 text-amber-800 border border-amber-200" : "bg-emerald-50 text-emerald-800 border border-emerald-200"}`}>
                          {b.requiere_prueba ? "Con prueba" : "Sin prueba"}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-1 truncate max-w-[160px]">{b.doctor}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-2 py-1 text-[11px] font-semibold ${
                          b.analisis_estado === "aprobado" ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : b.analisis_estado === "observado" ? "bg-red-50 text-[#A50D25] border border-red-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}>
                          {b.analisis_estado === "aprobado" ? "Aprobado" : b.analisis_estado === "observado" ? "Observado" : "Pendiente"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-2 py-1 text-[11px] font-semibold ${
                          b.pago_estado === "pagado" ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : b.pago_estado === "pendiente_caja" ? "bg-amber-50 text-amber-800 border border-amber-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}>
                          {b.pago_estado === "pagado" ? "Pagado" : b.pago_estado === "pendiente_caja" ? "Pendiente caja" : "Pendiente"}
                        </span>
                        <p className="text-[10px] text-slate-500 mt-1">{formatCLP(b.monto_clp)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => { setSelected(b); setNotice(""); }} className="inline-flex items-center gap-1 rounded-lg bg-[#0B2545] text-white px-3 py-1.5 text-xs font-medium hover:bg-[#163A63]">
                          Gestionar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {selected && (
        <PanelGestion
          booking={selected}
          saving={saving}
          notice={notice}
          onClose={() => { setSelected(null); setNotice(""); }}
          onSave={guardarCambios}
        />
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  note,
  color,
}: {
  icon: typeof CalendarDays;
  label: string;
  value: string;
  note: string;
  color: "navy" | "blue" | "green" | "slate";
}) {
  const bg = {
    navy: "bg-[#0B2545]",
    blue: "bg-[#163A63]",
    green: "bg-emerald-700",
    slate: "bg-slate-700",
  }[color];
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex items-start gap-4">
      <div className={`size-11 rounded-lg ${bg} text-white flex items-center justify-center shrink-0`}>
        <Icon className="size-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</p>
        <p className="text-2xl font-bold text-[#0B2545] mt-1 truncate">{value}</p>
        <p className="text-xs text-slate-500 mt-1 truncate">{note}</p>
      </div>
    </div>
  );
}

function PanelGestion({
  booking,
  saving,
  notice,
  onClose,
  onSave,
}: {
  booking: BookingRecord;
  saving: boolean;
  notice: string;
  onClose: () => void;
  onSave: (patch: Partial<BookingRecord>, mensaje: string) => Promise<void>;
}) {
  const [analisis, setAnalisis] = useState<AnalysisStatus>(booking.analisis_estado);
  const [observacion, setObservacion] = useState(booking.analisis_observacion);
  const [requierePrueba, setRequierePrueba] = useState(booking.requiere_prueba);
  const [doctor, setDoctor] = useState(booking.doctor);
  const pagoCaja = booking.pago_estado === "pagado";

  const tramite = booking.tramite as Tramite;
  const pruebaPorTramite = tramiteRequierePrueba(tramite);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50" role="dialog" aria-modal="true">
      <div className="w-full max-w-xl h-full bg-white shadow-2xl flex flex-col">
        <div className="bg-[#0B2545] text-white px-5 py-4 flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-white/70">Gestión de reserva</p>
            <h2 className="text-lg font-semibold font-mono mt-0.5">{booking.folio}</h2>
            <p className="text-sm text-white/80 mt-1">{booking.nombre} · {booking.rut}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg bg-white/10 hover:bg-white/20 size-8 flex items-center justify-center text-lg leading-none shrink-0">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 text-sm">
          {notice && (
            <div className={`rounded-lg border px-4 py-3 text-sm ${notice.includes("Error") || notice.includes("no encontrada") ? "border-red-200 bg-red-50 text-[#A50D25]" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
              {notice}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-4">
            <div><p className="text-xs text-slate-500">Fecha</p><p className="font-medium mt-0.5">{formatDateLong(booking.fecha)}</p></div>
            <div><p className="text-xs text-slate-500">Hora</p><p className="font-medium mt-0.5">{booking.hora} · {JORNADAS[booking.jornada as "manana" | "tarde"]?.label}</p></div>
            <div><p className="text-xs text-slate-500">Trámite</p><p className="font-medium mt-0.5">{booking.tramite}</p></div>
            <div><p className="text-xs text-slate-500">Monto</p><p className="font-medium mt-0.5">{formatCLP(booking.monto_clp)}</p></div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Documentos declarados</p>
            <ul className="space-y-1.5">
              {booking.documentos.map((d, i) => (
                <li key={i} className="flex items-start gap-2 text-slate-700 text-xs">
                  <CheckCircle2 className="size-3.5 text-emerald-600 mt-0.5 shrink-0" />
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Paso 2: Analiza */}
          <section className="rounded-xl border border-[#0B2545]/20 p-4 space-y-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center size-6 rounded-full bg-[#0B2545] text-white text-xs font-bold">2</span>
              <h3 className="font-semibold text-[#0B2545]">Analiza · Validación documental</h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Resultado del análisis</label>
              <div className="grid grid-cols-3 gap-2">
                {(["pendiente", "aprobado", "observado"] as AnalysisStatus[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAnalisis(a)}
                    className={`rounded-lg border px-2 py-2 text-xs font-medium capitalize ${
                      analisis === a ? "border-[#0B2545] bg-[#0B2545] text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="observacion" className="block text-xs font-medium text-slate-600 mb-1.5">Comentarios / observaciones</label>
              <textarea
                id="observacion"
                rows={3}
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                placeholder="Ej: Falta certificado de residencia vigente."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63] resize-none"
              />
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave({
                analisis_estado: analisis,
                analisis_observacion: observacion,
                analisis_por: "Funcionario municipal",
                analisis_at: new Date().toISOString(),
              }, "Análisis actualizado correctamente.")}
              className="rounded-lg bg-[#0B2545] text-white px-4 py-2 text-xs font-medium hover:bg-[#163A63] disabled:opacity-50"
            >
              Guardar análisis
            </button>
          </section>

          {/* Paso 3 y 4 */}
          <section className="rounded-xl border border-slate-200 p-4 space-y-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center size-6 rounded-full bg-[#163A63] text-white text-xs font-bold">3-4</span>
              <h3 className="font-semibold text-[#0B2545]">Modalidad y box de atención</h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Modalidad de examen</label>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setRequierePrueba(true)} className={`rounded-lg border px-3 py-2 text-xs font-medium ${requierePrueba ? "border-amber-500 bg-amber-50 text-amber-800" : "border-slate-200 text-slate-600"}`}>
                  Con prueba
                </button>
                <button type="button" onClick={() => setRequierePrueba(false)} className={`rounded-lg border px-3 py-2 text-xs font-medium ${!requierePrueba ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"}`}>
                  Sin prueba
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Según el trámite ({tramite}) corresponde: <span className="font-medium">{pruebaPorTramite ? "Con prueba" : "Sin prueba"}</span>. El funcionario puede modificarlo si la evaluación médica lo requiere.
              </p>
            </div>

            <div>
              <label htmlFor="doctor" className="block text-xs font-medium text-slate-600 mb-1.5">Box Médico / Psicotécnico asignado</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Stethoscope className="size-4" /></span>
                <select id="doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)} className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#163A63]/20 focus:border-[#163A63]">
                  <option value="">Seleccione box</option>
                  {DOCTORES.map((d) => <option key={d.id} value={d.nombre}>{d.box} · {d.nombre}</option>)}
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave({ requiere_prueba: requierePrueba, doctor }, "Modalidad y box actualizados.")}
              className="rounded-lg bg-[#163A63] text-white px-4 py-2 text-xs font-medium hover:bg-[#0B2545] disabled:opacity-50"
            >
              Guardar modalidad y box
            </button>
          </section>

          {/* Pago caja */}
          <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center size-6 rounded-full bg-amber-600 text-white"><Wallet className="size-3.5" /></span>
              <h3 className="font-semibold text-amber-900">Registro de pago en caja</h3>
            </div>
            <p className="text-xs text-amber-900/80">
              Estado actual: <span className="font-semibold">{booking.pago_estado === "pagado" ? "Pagado" : booking.pago_estado === "pendiente_caja" ? "Pendiente de pago en caja" : "Pendiente"}</span> · {formatCLP(booking.monto_clp)}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void onSave({
                  pago_estado: "pagado",
                  metodo_pago: "caja",
                  banco: "Caja Municipal",
                  codigo_operacion: `CAJA-${booking.folio.slice(-6)}`,
                  pagado_at: new Date().toISOString(),
                }, "Pago presencial registrado correctamente.")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-3 py-2 text-xs font-medium hover:bg-emerald-800 disabled:opacity-50"
              >
                <CheckCircle2 className="size-3.5" /> Confirmar pago en caja
              </button>
              <button
                type="button"
                disabled={saving || pagoCaja}
                onClick={() => void onSave({
                  pago_estado: "pendiente_caja",
                  metodo_pago: "caja",
                  banco: "",
                  codigo_operacion: "",
                  pagado_at: "",
                }, "Reserva marcada como pendiente de pago en caja.")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500 text-amber-800 px-3 py-2 text-xs font-medium hover:bg-amber-100 disabled:opacity-50"
              >
                Dejar pendiente en caja
              </button>
            </div>
          </section>
        </div>

        <div className="border-t border-slate-200 px-5 py-4 bg-slate-50 flex justify-between items-center shrink-0">
          <p className="text-xs text-slate-500">Folio <span className="font-mono font-semibold">{booking.folio}</span></p>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white text-slate-700 px-4 py-2 text-xs font-medium hover:bg-slate-100">Cerrar</button>
        </div>
      </div>
    </div>
  );
}
