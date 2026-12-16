"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X, ScanLine, AlertCircle, CheckCircle2 } from "lucide-react";
import { cleanRut, formatRut, isValidRut } from "@/lib/rut";

type ScanResult = {
  rut: string;
  serial?: string;
  raw: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onDetected: (result: ScanResult) => void;
};

function extractRutFromText(raw: string): ScanResult | null {
  const text = raw.trim();
  if (!text) return null;

  // 1) URL oficial Registro Civil / SIDIV (RUN=..., serial=...)
  try {
    if (text.startsWith("http://") || text.startsWith("https://")) {
      const url = new URL(text);
      const params = url.searchParams;
      const runParam =
        params.get("RUN") ||
        params.get("run") ||
        params.get("rut") ||
        params.get("RUT") ||
        params.get("dni") ||
        "";
      const serial = params.get("serial") || params.get("Serial") || params.get("SERIAL") || undefined;
      if (runParam) {
        const formatted = formatRut(runParam);
        if (isValidRut(formatted)) return { rut: formatted, serial, raw: text };
      }
      // sometimes RUN is in the path
      const pathMatch = url.pathname.match(/(\d{7,8}-?[\dkK])/);
      if (pathMatch) {
        const formatted = formatRut(pathMatch[1]);
        if (isValidRut(formatted)) return { rut: formatted, serial, raw: text };
      }
    }
  } catch {
    // not a URL, continue
  }

  // 2) JSON (ID digital / apps)
  try {
    if (text.startsWith("{") && text.endsWith("}")) {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const run = (obj.RUN ?? obj.run ?? obj.rut ?? obj.RUT ?? obj.dni ?? "") as string;
      const serial = (obj.serial ?? obj.Serial ?? obj.numeroDocumento ?? obj.documentNumber ?? "") as string;
      if (run) {
        const formatted = formatRut(String(run));
        if (isValidRut(formatted)) return { rut: formatted, serial: serial || undefined, raw: text };
      }
    }
  } catch {
    // ignore
  }

  // 3) Texto plano con RUN/RUT etiquetado o suelto
  const labeled = text.match(/(?:RUN|RUT|run|rut)\s*[:=]?\s*([0-9.\-]{7,12}[\dkK])/);
  if (labeled) {
    const formatted = formatRut(labeled[1]);
    if (isValidRut(formatted)) {
      const serialMatch = text.match(/(?:serial|SERIAL|folio|N[°ºo])\s*[:=]?\s*([A-Z0-9.\-]+)/i);
      return { rut: formatted, serial: serialMatch?.[1], raw: text };
    }
  }

  // 4) Cualquier RUT chileno válido incrustado
  const candidates = text.match(/[0-9]{1,2}\.?[0-9]{3}\.?[0-9]{3}-?[\dkK]|[0-9]{7,8}-?[\dkK]/g) || [];
  for (const c of candidates) {
    const formatted = formatRut(c);
    if (isValidRut(formatted)) return { rut: formatted, raw: text };
  }

  // 5) Fallback: secuencia larga de dígitos que podría ser RUN sin DV formateado (no asumimos)
  const cleaned = cleanRut(text);
  if (cleaned.length >= 8 && cleaned.length <= 9) {
    const formatted = formatRut(cleaned);
    if (isValidRut(formatted)) return { rut: formatted, raw: text };
  }

  return null;
}

export default function CarnetQrScanner({ open, onClose, onDetected }: Props) {
  const [error, setError] = useState<string>("");
  const [starting, setStarting] = useState(false);
  const [lastRead, setLastRead] = useState<string>("");
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const mountedRef = useRef(false);
  const handledRef = useRef(false);
  const containerId = "carnet-qr-reader";

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setError("");
    setLastRead("");
    setStarting(true);

    let cancelled = false;

    const start = async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;

        // clean previous instance if any
        if (scannerRef.current) {
          try {
            await scannerRef.current.stop();
            await scannerRef.current.clear();
          } catch {
            /* ignore */
          }
          scannerRef.current = null;
        }

        const scanner = new Html5Qrcode(containerId, { verbose: false });
        scannerRef.current = scanner;

        const onScanSuccess = (decodedText: string) => {
          if (handledRef.current) return;
          setLastRead(decodedText);
          const parsed = extractRutFromText(decodedText);
          if (!parsed) {
            setError("QR detectado, pero no se encontró un RUN/RUT válido. Intente nuevamente con el reverso de la cédula.");
            return;
          }
          handledRef.current = true;
          setError("");
          void (async () => {
            try {
              await scanner.stop();
              await scanner.clear();
            } catch {
              /* ignore */
            }
            scannerRef.current = null;
            if (mountedRef.current) onDetected(parsed);
          })();
        };

        const config = { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1.0, rememberLastUsedCamera: true };

        try {
          await scanner.start({ facingMode: "environment" }, config, onScanSuccess, () => {});
        } catch {
          // fallback: pick any camera
          const cameras = await Html5Qrcode.getCameras();
          if (!cameras || cameras.length === 0) {
            throw new Error("No se encontró ninguna cámara en este dispositivo.");
          }
          const back = cameras.find((c) => /back|rear|trasera|environment/i.test(c.label)) || cameras[cameras.length - 1];
          await scanner.start(back.id, config, onScanSuccess, () => {});
        }

        if (!cancelled) setStarting(false);
      } catch (e) {
        if (!cancelled) {
          setStarting(false);
          const msg = e instanceof Error ? e.message : "No se pudo iniciar la cámara.";
          if (/Permission|NotAllowed|denied/i.test(msg)) {
            setError("Permiso de cámara denegado. Autorice el acceso a la cámara para escanear su cédula.");
          } else if (/not found|no camera|No se encontró/i.test(msg)) {
            setError("No se detectó una cámara. Puede usar el botón de simulación para la demostración.");
          } else {
            setError(`No se pudo iniciar el escáner: ${msg}`);
          }
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s) {
        void (async () => {
          try {
            const state = s.getState();
            // 2 = SCANNING
            if (state === 2) await s.stop();
            await s.clear();
          } catch {
            /* ignore */
          }
        })();
      }
    };
  }, [open, onDetected]);

  if (!open) return null;

  const simulate = () => {
    const sample = "https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5&type=CEDULA&serial=123456789";
    const parsed = extractRutFromText(sample);
    if (parsed) onDetected(parsed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="Escanear QR de cédula">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-[#0B2545] text-white">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-lg bg-white/10 flex items-center justify-center">
              <Camera className="size-5 text-[#D4A017]" />
            </div>
            <div>
              <p className="font-semibold leading-tight">Escanear Cédula de Identidad</p>
              <p className="text-xs text-white/70">Lectura de QR (reverso del carnet)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 text-white/80 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="p-5">
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 flex gap-3 mb-4">
            <ScanLine className="size-5 text-sky-700 shrink-0 mt-0.5" />
            <p>
              Apunte la cámara al <span className="font-medium">código QR al reverso de su Cédula de Identidad</span>.
              El sistema extraerá su RUN y verificará si tiene antecedentes previos en Lebu.
            </p>
          </div>

          <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-300 aspect-square max-h-[340px] mx-auto">
            <div id={containerId} className="w-full h-full [&_video]:!w-full [&_video]:!h-full [&_video]:!object-cover" />
            {starting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white bg-slate-900/70">
                <span className="size-8 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                <p className="text-sm">Iniciando cámara…</p>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex gap-3">
              <AlertCircle className="size-5 text-amber-700 shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}

          {!error && lastRead && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex gap-3">
              <CheckCircle2 className="size-5 text-emerald-700 shrink-0 mt-0.5" />
              <p>QR leído. Verificando RUN…</p>
            </div>
          )}

          <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              Compatible con QR de cédula chilena (Registro Civil / SIDIV).
            </p>
            <button
              type="button"
              onClick={simulate}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Simular escaneo de carnet de ejemplo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export type { ScanResult };
