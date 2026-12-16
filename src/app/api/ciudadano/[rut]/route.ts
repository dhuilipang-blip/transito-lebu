import { NextResponse } from "next/server";
import { rutToDb, isValidRut } from "@/lib/rut";
import { buscarEnPadron } from "@/lib/ciudadano-padron";
import { findLatestBookingByRut } from "@/lib/bookings";

type CiudadanoDatos = {
  nombreCompleto: string;
  telefono: string;
  correo: string;
  sector: string;
  claseAnterior?: string;
};

type Respuesta =
  | { encontrado: true; origen: "padron_municipal" | "historial"; datos: CiudadanoDatos }
  | { encontrado: false; origen: "no_encontrado" };

export async function GET(
  _request: Request,
  context: { params: Promise<{ rut: string }> }
) {
  const { rut: rawRut } = await context.params;
  const rut = decodeURIComponent(rawRut || "");

  if (!isValidRut(rut)) {
    return NextResponse.json<Respuesta>({ encontrado: false, origen: "no_encontrado" }, { status: 400 });
  }

  const rutDb = rutToDb(rut);

  // 1) Padrón municipal / demostración local
  const padron = buscarEnPadron(rutDb);
  if (padron) {
    return NextResponse.json<Respuesta>({
      encontrado: true,
      origen: "padron_municipal",
      datos: {
        nombreCompleto: padron.nombreCompleto,
        telefono: padron.telefono,
        correo: padron.correo,
        sector: padron.sector,
        claseAnterior: padron.claseAnterior,
      },
    });
  }

  // 2) Historial de reservas previas (Supabase / respaldo local en servidor no disponible)
  const prev = await findLatestBookingByRut(rutDb);
  if (prev) {
    return NextResponse.json<Respuesta>({
      encontrado: true,
      origen: "historial",
      datos: {
        nombreCompleto: prev.nombre,
        telefono: prev.telefono,
        correo: prev.correo,
        sector: prev.sector,
        claseAnterior: prev.clase || undefined,
      },
    });
  }

  // 3) Integración oficial (producción) — preparada para convenio
  // Ejemplo (referencial, no activo):
  // const srcei = await fetch(`https://api.registrocivil.cl/v1/ciudadano/${rutDb}`, {
  //   headers: { Authorization: `Bearer ${process.env.SRCEI_API_KEY}` },
  //   cache: "no-store",
  // });
  // if (srcei.ok) { const d = await srcei.json(); return NextResponse.json({ encontrado: true, origen: "padron_municipal", datos: { ... } }); }
  //
  // ClaveÚnica (OAuth/OIDC) también puede alimentar estos campos una vez autenticado el vecino.

  return NextResponse.json<Respuesta>({ encontrado: false, origen: "no_encontrado" });
}
