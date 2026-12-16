"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X, ScanLine, AlertCircle, CheckCircle2 } from "lucide-react";
import { formatRut, isValidRut } from "@/lib/rut";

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

  // 1) Patrones prioritarios (cédula chilena / Registro Civil)
  const runMatch =
    text.match(/[?&]RUN=([0-9]{6,8})-?([0-9kK])/i) ||
    text.match(/RUN[=:\s]+([0-9]{6,8})-?([0-9kK])/i) ||
    text.match(/[?&]RUT=([0-9]{6,8})-?([0-9kK])/i) ||
    text.match(/RUT[=:\s]+([0-9]{6,8})-?([0-9kK])/i);

  const serialMatch =
    text.match(/SERIAL[=:\s]+([A-Z0-9]+)/i) ||
    text.match(/N[°o]?\s*DOC[=:\s]+([A-Z0-9]+)/i) ||
    text.match(/[?&]serial=([A-Z0-9]+)/i) ||
    text.match(/[?&]NUMERO_DOCUMENTO=([A-Z0-9]+)/i);

  if (runMatch) {
    const rut = formatRut(`${runMatch[1]}${runMatch[2]}`);
    if (isValidRut(rut)) {
      return { rut, serial: serialMatch?.[1], raw: text };
    }
  }

  // 2) URL oficial (query params)
  try {
    if (text.startsWith("http://") || text.startsWith("https://")) {
      const url = new URL(text);
      const params = url.searchParams;
      const runParam =
        params.get("RUN") || params.get("run") || params.get("rut") || params.get("RUT") || "";
      const serial =
        params.get("serial") ||
        params.get("Serial") ||
        params.get("SERIAL") ||
        params.get("NUMERO_DOCUMENTO") ||
        params.get("numero_documento") ||
        serialMatch?.[1];
      if (runParam) {
        const rut = formatRut(runParam);
        if (isValidRut(rut)) return { rut, serial: serial || undefined, raw: text };
      }
      // RUN en path
      const pathMatch = url.pathname.match(/([0-9]{7,8}-?[0-9kK])/i);
      if (pathMatch) {
        const rut = formatRut(pathMatch[1]);
        if (isValidRut(rut)) return { rut, serial: serial || undefined, raw: text };
      }
    }
  } catch {
    // no URL
  }

  // 3) JSON (ID digital / apps)
  try {
    if (text.startsWith("{") && text.endsWith("}")) {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const run = (obj.RUN ?? obj.run ?? obj.rut ?? obj.RUT ?? obj.dni ?? "") as string;
      const serial = (obj.serial ?? obj.Serial ?? obj.numeroDocumento ?? obj.documentNumber ?? obj.NUMERO_DOCUMENTO ?? "") as string;
      if (run) {
        const rut = formatRut(String(run));
        if (isValidRut(rut)) return { rut, serial: String(serial || serialMatch?.[1] || "") || undefined, raw: text };
      }
    }
  } catch {
    // ignore
  }

  // 4) Último recurso: RUT válido incrustado (solo si valida Módulo 11)
  const candidates = text.match(/[0-9]{1,2}\.?[0-9]{3}\.?[0-9]{3}-?[0-9kK]|[0-9]{7,8}-?[0-9kK]/g) || [];
  for (const c of candidates) {
    const rut = formatRut(c);
    if (isValidRut(rut)) return { rut, serial: serialMatch?.[1], raw: text };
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
            setError(`QR leído, pero no se detectó un RUN válido. Contenido leído: "${decodedText.slice(0, 180)}${decodedText.length > 180 ? "…" : ""}"`);
            return;
          }
          handledRef.current = true;
          setError("");
          // pequeña pausa para mostrar la lectura cruda antes de cerrar
          setTimeout(() => {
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
          }, 350);
        };

        const videoConstraints: MediaTrackConstraints = {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        };

        const config = {
          fps: 10,
          qrbox: { width: 260, height: 260 },
          aspectRatio: 1.0,
          rememberLastUsedCamera: true,
          videoConstraints,
          // Mejor lectura para QR denso de cédula chilena (Registro Civil)
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        } as const;

        try {
          await scanner.start({ facingMode: "environment" }, config, onScanSuccess, () => {});
        } catch {
          // fallback: elegir cámara trasera explícita con constraints de alta resolución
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
    // Solo para demostración en computador (botón explícito). No se usa como fallback automático.
    const sample = "https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5&type=CEDULA&serial=ABC123456";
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
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 flex gap-3">
              <AlertCircle className="size-5 text-red-700 shrink-0 mt-0.5" />
              <p className="break-words">{error}</p>
            </div>
          )}

          {!error && lastRead && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex gap-3">
              <CheckCircle2 className="size-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-medium">QR leído. Verificando RUN…</p>
                <p className="mt-1 text-[11px] text-emerald-800/90 break-all">
                  Lectura QR: {lastRead.slice(0, 220)}{lastRead.length > 220 ? "…" : ""}
                </p>
              </div>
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
