import { supabase, isSupabaseConfigured } from "./supabase";

export type PaymentStatus = "pendiente" | "pagado" | "pendiente_caja";
export type AnalysisStatus = "pendiente" | "aprobado" | "observado";
export type PaymentMethod = "transferencia" | "webpay" | "caja" | "";

export type BookingRecord = {
  id: string;
  folio: string;
  created_at: string;
  rut: string;
  nombre: string;
  telefono: string;
  correo: string;
  sector: string;
  tramite: string;
  clase: string;
  requiere_prueba: boolean;
  fecha: string; // YYYY-MM-DD
  jornada: "manana" | "tarde";
  hora: string; // HH:MM
  doctor: string;
  documentos: string[];
  estado: "confirmada" | "cancelada";

  // Pago
  monto_clp: number;
  metodo_pago: PaymentMethod;
  banco: string;
  codigo_operacion: string;
  pago_estado: PaymentStatus;
  pagado_at: string;

  // Analisis municipal (Paso 2)
  analisis_estado: AnalysisStatus;
  analisis_observacion: string;
  analisis_por: string;
  analisis_at: string;
};

const STORAGE_KEY = "transito-lebu-reservas";

function migrateRecord(raw: Partial<BookingRecord>): BookingRecord {
  const r = raw as Record<string, unknown>;
  const id = String(r.id ?? generateId());
  return {
    id,
    folio: String(r.folio ?? folioFromId(id)),
    created_at: String(r.created_at ?? new Date().toISOString()),
    rut: String(r.rut ?? ""),
    nombre: String(r.nombre ?? ""),
    telefono: String(r.telefono ?? ""),
    correo: String(r.correo ?? ""),
    sector: String(r.sector ?? ""),
    tramite: String(r.tramite ?? ""),
    clase: String(r.clase ?? ""),
    requiere_prueba: Boolean(r.requiere_prueba),
    fecha: String(r.fecha ?? ""),
    jornada: (r.jornada === "tarde" ? "tarde" : "manana") as "manana" | "tarde",
    hora: String(r.hora ?? ""),
    doctor: String(r.doctor ?? ""),
    documentos: Array.isArray(r.documentos) ? (r.documentos as string[]) : [],
    estado: r.estado === "cancelada" ? "cancelada" : "confirmada",
    monto_clp: Number(r.monto_clp ?? 0),
    metodo_pago: (["transferencia", "webpay", "caja"].includes(String(r.metodo_pago))
      ? String(r.metodo_pago)
      : "") as PaymentMethod,
    banco: String(r.banco ?? ""),
    codigo_operacion: String(r.codigo_operacion ?? ""),
    pago_estado: (["pagado", "pendiente_caja", "pendiente"].includes(String(r.pago_estado))
      ? String(r.pago_estado)
      : "pendiente") as PaymentStatus,
    pagado_at: String(r.pagado_at ?? ""),
    analisis_estado: (["aprobado", "observado", "pendiente"].includes(String(r.analisis_estado))
      ? String(r.analisis_estado)
      : "pendiente") as AnalysisStatus,
    analisis_observacion: String(r.analisis_observacion ?? ""),
    analisis_por: String(r.analisis_por ?? ""),
    analisis_at: String(r.analisis_at ?? ""),
  };
}

function readLocal(): BookingRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<BookingRecord>[]).map(migrateRecord);
  } catch {
    return [];
  }
}

function writeLocal(items: BookingRecord[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function generateId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `loc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function folioFromId(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const tail = clean.slice(-6).padStart(6, "0");
  const y = new Date().getFullYear();
  return `LEBU-${y}-${tail}`;
}

export function generateOperacionCode(): string {
  const n = Math.floor(10000000 + Math.random() * 90000000);
  return `OP-${n}`;
}

export async function countBookingsBySlot(
  fecha: string,
  jornada: "manana" | "tarde"
): Promise<number> {
  if (isSupabaseConfigured && supabase) {
    const { count, error } = await supabase
      .from("reservas")
      .select("id", { count: "exact", head: true })
      .eq("fecha", fecha)
      .eq("jornada", jornada)
      .eq("estado", "confirmada");
    if (error) {
      console.warn("Supabase count error, usando respaldo local:", error.message);
      return readLocal().filter(
        (r) => r.fecha === fecha && r.jornada === jornada && r.estado === "confirmada"
      ).length;
    }
    return count ?? 0;
  }
  return readLocal().filter(
    (r) => r.fecha === fecha && r.jornada === jornada && r.estado === "confirmada"
  ).length;
}

export async function getBookedHours(
  fecha: string,
  jornada: "manana" | "tarde"
): Promise<string[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("reservas")
      .select("hora")
      .eq("fecha", fecha)
      .eq("jornada", jornada)
      .eq("estado", "confirmada");
    if (error) {
      console.warn("Supabase hours error, usando respaldo local:", error.message);
      return readLocal()
        .filter((r) => r.fecha === fecha && r.jornada === jornada && r.estado === "confirmada")
        .map((r) => r.hora);
    }
    return (data ?? []).map((r: { hora: string }) => r.hora);
  }
  return readLocal()
    .filter((r) => r.fecha === fecha && r.jornada === jornada && r.estado === "confirmada")
    .map((r) => r.hora);
}

export type CreateBookingInput = Omit<
  BookingRecord,
  "id" | "folio" | "created_at" | "estado" | "analisis_estado" | "analisis_observacion" | "analisis_por" | "analisis_at"
>;

export async function createBooking(
  input: CreateBookingInput
): Promise<{ ok: true; booking: BookingRecord } | { ok: false; error: string }> {
  const id = generateId();
  const record: BookingRecord = {
    ...input,
    id,
    folio: folioFromId(id),
    created_at: new Date().toISOString(),
    estado: "confirmada",
    analisis_estado: "pendiente",
    analisis_observacion: "",
    analisis_por: "",
    analisis_at: "",
  };

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from("reservas").insert(record);
    if (error) {
      console.warn("Supabase insert error, usando respaldo local:", error.message);
      const items = readLocal();
      const conflict = items.find(
        (r) =>
          r.fecha === record.fecha &&
          r.jornada === record.jornada &&
          r.hora === record.hora &&
          r.estado === "confirmada"
      );
      if (conflict) return { ok: false, error: "La hora seleccionada ya no está disponible." };
      items.push(record);
      writeLocal(items);
      return { ok: true, booking: record };
    }
    return { ok: true, booking: record };
  }

  const items = readLocal();
  const conflict = items.find(
    (r) =>
      r.fecha === record.fecha &&
      r.jornada === record.jornada &&
      r.hora === record.hora &&
      r.estado === "confirmada"
  );
  if (conflict) return { ok: false, error: "La hora seleccionada ya no está disponible." };
  items.push(record);
  writeLocal(items);
  return { ok: true, booking: record };
}

export async function listBookings(): Promise<BookingRecord[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("reservas")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) {
      console.warn("Supabase list error, usando respaldo local:", error.message);
      return readLocal().sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    }
    return (data ?? []).map((r) => migrateRecord(r as Partial<BookingRecord>));
  }
  return readLocal().sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export async function findLatestBookingByRut(rut: string): Promise<BookingRecord | null> {
  const target = rut.trim().toUpperCase();
  if (!target) return null;
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("reservas")
      .select("*")
      .eq("rut", target)
      .order("created_at", { ascending: false })
      .limit(1);
    if (!error && data && data.length > 0) {
      return migrateRecord(data[0] as Partial<BookingRecord>);
    }
  }
  const items = readLocal().filter((r) => r.rut.toUpperCase() === target);
  if (items.length === 0) return null;
  items.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return items[0];
}

export async function findBookingsByRut(rut: string): Promise<BookingRecord[]> {
  const target = rut.trim().toUpperCase();
  if (!target) return [];
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("reservas")
      .select("*")
      .eq("rut", target)
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error && data) return (data as Partial<BookingRecord>[]).map(migrateRecord);
  }
  return readLocal()
    .filter((r) => r.rut.toUpperCase() === target)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export async function findBookingByFolio(folio: string): Promise<BookingRecord | null> {
  const target = folio.trim().toUpperCase();
  if (!target) return null;
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("reservas")
      .select("*")
      .eq("folio", target)
      .limit(1);
    if (!error && data && data.length > 0) return migrateRecord(data[0] as Partial<BookingRecord>);
  }
  return readLocal().find((r) => r.folio.toUpperCase() === target) ?? null;
}

export async function cancelBooking(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from("reservas").update({ estado: "cancelada" }).eq("id", id);
    if (error) {
      console.warn("Supabase cancel error, usando respaldo local:", error.message);
    } else {
      return { ok: true };
    }
  }
  const items = readLocal();
  const idx = items.findIndex((r) => r.id === id);
  if (idx === -1) return { ok: false, error: "Reserva no encontrada." };
  items[idx] = { ...items[idx], estado: "cancelada" };
  writeLocal(items);
  return { ok: true };
}

export async function seedBookings(records: BookingRecord[]): Promise<{ ok: true } | { ok: false; error: string }> {
  if (isSupabaseConfigured && supabase) {
    // Inserta directamente en Supabase (upsert por folio) para persistencia real en la nube.
    const { error } = await supabase
      .from("reservas")
      .upsert(records, { onConflict: "folio", ignoreDuplicates: false });
    if (error) {
      console.warn("Supabase seed upsert error, fallback individual:", error.message);
      for (const r of records) {
        const { data, error: selErr } = await supabase.from("reservas").select("id").eq("folio", r.folio).limit(1);
        if (selErr) return { ok: false, error: `Supabase: ${selErr.message}` };
        if (data && data.length > 0) {
          const { error: upErr } = await supabase.from("reservas").update(r).eq("folio", r.folio);
          if (upErr) return { ok: false, error: `Supabase: ${upErr.message}` };
        } else {
          const { error: insErr } = await supabase.from("reservas").insert(r);
          if (insErr) return { ok: false, error: `Supabase: ${insErr.message}` };
        }
      }
    }
    return { ok: true };
  }
  const items = readLocal();
  for (const r of records) {
    const idx = items.findIndex((x) => x.folio === r.folio);
    if (idx >= 0) items[idx] = { ...items[idx], ...r };
    else items.push(r);
  }
  writeLocal(items);
  return { ok: true };
}

export async function updateBooking(
  id: string,
  patch: Partial<BookingRecord>
): Promise<{ ok: true; booking: BookingRecord } | { ok: false; error: string }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("reservas")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) {
      console.warn("Supabase update error, usando respaldo local:", error.message);
      const items = readLocal();
      const idx = items.findIndex((r) => r.id === id);
      if (idx === -1) return { ok: false, error: "Reserva no encontrada." };
      const updated = { ...items[idx], ...patch };
      items[idx] = updated;
      writeLocal(items);
      return { ok: true, booking: updated };
    }
    return { ok: true, booking: migrateRecord(data as Partial<BookingRecord>) };
  }

  const items = readLocal();
  const idx = items.findIndex((r) => r.id === id);
  if (idx === -1) return { ok: false, error: "Reserva no encontrada." };
  const updated = { ...items[idx], ...patch };
  items[idx] = updated;
  writeLocal(items);
  return { ok: true, booking: updated };
}
