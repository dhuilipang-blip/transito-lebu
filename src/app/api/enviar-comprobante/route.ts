import { NextResponse } from "next/server";

type ComprobantePayload = {
  folio?: string;
  nombre?: string;
  rut?: string;
  email?: string;
  telefono?: string;
  tramite?: string;
  claseLicencia?: string;
  fecha?: string;
  hora?: string;
  jornada?: string;
  box?: string;
  valorPagado?: string;
  metodoPago?: string;
  numeroOperacion?: string;
};

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(request: Request) {
  let body: ComprobantePayload;
  try {
    body = (await request.json()) as ComprobantePayload;
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const folio = String(body.folio ?? "").trim();
  const nombre = String(body.nombre ?? "").trim();
  const rut = String(body.rut ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const telefono = String(body.telefono ?? "").trim();
  const tramite = String(body.tramite ?? "").trim();
  const claseLicencia = String(body.claseLicencia ?? "").trim();
  const fecha = String(body.fecha ?? "").trim();
  const hora = String(body.hora ?? "").trim();
  const jornada = String(body.jornada ?? "").trim();
  const box = String(body.box ?? "").trim();
  const valorPagado = String(body.valorPagado ?? "").trim();
  const metodoPago = String(body.metodoPago ?? "").trim();
  const numeroOperacion = String(body.numeroOperacion ?? "").trim();

  if (!email || !isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "Correo destinatario inválido." }, { status: 400 });
  }
  if (!folio) {
    return NextResponse.json({ ok: false, error: "Folio faltante." }, { status: 400 });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "Servicio de correo no configurado (RESEND_API_KEY)." },
      { status: 200 }
    );
  }

  const rows: Array<[string, string]> = [
    ["Folio", folio],
    ["Nombre", nombre],
    ["RUT", rut],
    ["Teléfono", telefono],
    ["Correo", email],
    ["Trámite", tramite],
    ["Clase licencia", claseLicencia],
    ["Fecha", fecha],
    ["Hora", hora],
    ["Jornada", jornada],
    ["Box / Evaluación", box],
    ["Valor pagado", valorPagado],
    ["Medio de pago", metodoPago],
    ["N° de operación", numeroOperacion || "Pendiente / No aplica"],
  ];

  const rowsHtml = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 12px;border:1px solid #dbe3ee;background:#f8fafc;font-weight:600;color:#0B2545;width:38%;">${esc(label)}</td>
          <td style="padding:10px 12px;border:1px solid #dbe3ee;color:#1f2937;">${esc(value || "-")}</td>
        </tr>`
    )
    .join("");

  const html = `
<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Comprobante de Reserva</title>
  </head>
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <div style="max-width:720px;margin:0 auto;padding:24px 16px;">
      <div style="background:#0B2545;color:#ffffff;padding:24px 24px 18px 24px;border-radius:10px 10px 0 0;border-bottom:4px solid #D4A017;">
        <p style="margin:0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#f3d36a;font-weight:700;">Ilustre Municipalidad de Lebu</p>
        <h1 style="margin:8px 0 4px 0;font-size:24px;line-height:1.2;">Dirección de Tránsito y Transporte Público</h1>
        <p style="margin:0;font-size:14px;color:#dbe7f5;">Comprobante / Boleta de Reserva de Hora - Licencias de Conducir</p>
      </div>

      <div style="background:#ffffff;padding:24px;border:1px solid #dbe3ee;border-top:0;">
        <p style="margin:0 0 14px 0;font-size:15px;">Estimado/a <strong>${esc(nombre || "vecino/a")}</strong>,</p>
        <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
          Su reserva de hora ha sido registrada correctamente. A continuación encontrará el detalle de su comprobante.
          Presente este correo (impreso o digital) el día de su atención.
        </p>

        <div style="margin:0 0 18px 0;padding:14px 16px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;">
          <p style="margin:0;font-size:13px;color:#065f46;"><strong>Folio de reserva:</strong> <span style="font-family:Consolas,monospace;font-size:15px;">${esc(folio)}</span></p>
        </div>

        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px;">
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div style="margin-top:22px;padding:16px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
          <p style="margin:0 0 10px 0;font-size:14px;font-weight:700;color:#0B2545;">Requisitos e indicaciones para el día de atención</p>
          <ul style="margin:0;padding-left:20px;color:#334155;font-size:13px;line-height:1.7;">
            <li>Preséntese 10 minutos antes de la hora agendada con este comprobante y su cédula de identidad.</li>
            <li>Debe portar todos los documentos originales exigidos para su trámite.</li>
            <li>La reserva está sujeta a aprobación del análisis documental municipal.</li>
            <li>Si no puede asistir, anule o gestione su hora con anticipación para liberar el cupo.</li>
          </ul>
        </div>

        <div style="margin-top:20px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
          <p style="margin:0 0 8px 0;font-size:13px;color:#334155;">Para consultar o anular su hora en línea, ingrese a:</p>
          <p style="margin:0;">
            <a href="https://transito-lebu.vercel.app" style="display:inline-block;background:#0B2545;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:6px;font-size:13px;font-weight:600;">
              https://transito-lebu.vercel.app
            </a>
          </p>
        </div>
      </div>

      <div style="background:#f8fafc;padding:16px 24px;border:1px solid #dbe3ee;border-top:0;border-radius:0 0 10px 10px;font-size:12px;color:#64748b;line-height:1.6;">
        <p style="margin:0;"><strong>Dirección de Tránsito y Transporte Público</strong> · Ilustre Municipalidad de Lebu</p>
        <p style="margin:4px 0 0 0;">Av. Saavedra N° 465, Lebu, Región del Biobío · Tel: (41) 251 2000</p>
        <p style="margin:8px 0 0 0;">Este es un mensaje automático. No responda a este correo.</p>
      </div>
    </div>
  </body>
</html>`;

  try {
    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Tránsito Municipalidad de Lebu <onboarding@resend.dev>",
        to: [email],
        subject: `Comprobante de Reserva de Hora - Folio ${folio}`,
        html,
      }),
    });

    const data = (await resendRes.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };

    if (!resendRes.ok) {
      const msg = typeof data.message === "string" && data.message ? data.message : `Error Resend (${resendRes.status})`;
      return NextResponse.json({ ok: false, error: msg }, { status: 200 });
    }

    return NextResponse.json({ ok: true, id: data.id ?? null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Error de red al enviar correo.";
    return NextResponse.json({ ok: false, error: msg }, { status: 200 });
  }
}
