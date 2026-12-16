"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X, ScanLine, AlertCircle, CheckCircle2, ImagePlus } from "lucide-react";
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

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

function getBarcodeDetector(): BarcodeDetectorLike | null {
  const BD = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike })
    .BarcodeDetector;
  if (!BD) return null;
  try {
    return new BD({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

function extractRutFromText(raw: string): ScanResult | null {
  const text = raw.trim();
  if (!text) return null;

  let runParam = "";
  let serial = "";

  // URL del Registro Civil / SIDIV (parámetro RUN)
  try {
    if (text.startsWith("http://") || text.startsWith("https://")) {
      const url = new URL(text);
      runParam = url.searchParams.get("RUN") || url.searchParams.get("run") || "";
      serial = url.searchParams.get("serial") || url.searchParams.get("SERIAL") || "";
    }
  } catch {
    // no URL
  }

  if (!runParam) {
    const m = text.match(/RUN[=:\s]+([0-9]{6,8}-?[0-9kK])/i) || text.match(/[?&]run=([0-9]{6,8}-?[0-9kK])/i);
    if (m) runParam = m[1];
  }
  if (!serial) {
    const sm = text.match(/[?&]serial=([A-Z0-9]+)/i) || text.match(/SERIAL[=:\s]+([A-Z0-9]+)/i);
    if (sm) serial = sm[1];
  }

  if (runParam) {
    const rut = formatRut(runParam);
    if (isValidRut(rut)) return { rut, serial: serial || undefined, raw: text };
  }

  // Fallback: JSON con RUN/rut (algunos carnets)
  try {
    if (text.startsWith("{") && text.endsWith("}")) {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const run = String(obj.RUN ?? obj.run ?? obj.rut ?? obj.RUT ?? "");
      const srl = String(obj.serial ?? obj.Serial ?? obj.NUMERO_DOCUMENTO ?? obj.numeroDocumento ?? "");
      if (run) {
        const rut = formatRut(run);
        if (isValidRut(rut)) return { rut, serial: srl || undefined, raw: text };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

async function decodeWithJsQr(source: CanvasImageSource, width: number, height: number): Promise<string | null> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const { default: jsQR } = await import("jsqr");
  const code = jsQR(imageData.data, width, height, { inversionAttempts: "attemptBoth" });
  return code?.data?.trim() || null;
}

async function decodeImageFile(file: File): Promise<string | null> {
  // Preferir createImageBitmap (rápido, maneja orientación en navegadores modernos)
  if ("createImageBitmap" in window) {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        // Intento con detector + jsQR en paralelo
        const detector = getBarcodeDetector();
        const jsqrPromise = decodeWithJsQr(bitmap, bitmap.width, bitmap.height).catch(() => null);
        const detectorPromise = detector
          ? detector.detect(bitmap).then((bs) => bs.find((b) => b.rawValue)?.rawValue?.trim() || null).catch(() => null)
          : Promise.resolve(null);
        const [byDetector, byJsqr] = await Promise.all([detectorPromise, jsqrPromise]);
        return byDetector || byJsqr || null;
      } finally {
        bitmap.close();
      }
    } catch {
      // fallback a Image()
    }
  }

  // Fallback: cargar como <img>
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("No se pudo cargar la imagen."));
      image.src = url;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const detector = getBarcodeDetector();
    // dibujar a canvas para jsQR y también como fuente para detector
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);

    const jsqrPromise = (async () => {
      const imageData = ctx.getImageData(0, 0, width, height);
      const { default: jsQR } = await import("jsqr");
      const code = jsQR(imageData.data, width, height, { inversionAttempts: "attemptBoth" });
      return code?.data?.trim() || null;
    })().catch(() => null);

    const detectorPromise = detector
      ? detector.detect(canvas).then((bs) => bs.find((b) => b.rawValue)?.rawValue?.trim() || null).catch(() => null)
      : Promise.resolve(null);

    const [byDetector, byJsqr] = await Promise.all([detectorPromise, jsqrPromise]);
    return byDetector || byJsqr || null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function CarnetQrScannerBody({ onClose, onDetected }: Omit<Props, "open">) {
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(true);
  const [lastRead, setLastRead] = useState("");
  const [status, setStatus] = useState("Buscando código QR...");
  const [decodingPhoto, setDecodingPhoto] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const detectBusyRef = useRef(false);
  const handledRef = useRef(false);
  const mountedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const stopAll = () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }
      const v = videoRef.current;
      if (v) {
        v.pause();
        v.srcObject = null;
      }
    };

    const handleDecoded = (decodedText: string) => {
      if (handledRef.current || cancelled) return;
      const raw = decodedText.trim();
      if (!raw) return;
      setLastRead(raw);
      const parsed = extractRutFromText(raw);
      if (!parsed) {
        setError(
          `QR leído, pero no se detectó un RUN válido. Contenido leído: "${raw.slice(0, 220)}${raw.length > 220 ? "…" : ""}"`
        );
        setStatus("Buscando código QR...");
        return;
      }
      handledRef.current = true;
      setError("");
      setStatus("RUN detectado. Completando datos…");
      stopAll();
      // Pequeña pausa para que el usuario vea la confirmación visual
      setTimeout(() => {
        if (mountedRef.current) onDetected(parsed);
      }, 250);
    };

    const scanFrame = async () => {
      if (cancelled || handledRef.current || detectBusyRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      detectBusyRef.current = true;
      try {
        const width = video.videoWidth;
        const height = video.videoHeight;

        // 1) BarcodeDetector nativo sobre el video (rápido)
        const detector = getBarcodeDetector();
        if (detector) {
          try {
            const barcodes = await detector.detect(video);
            const value = barcodes.find((b) => b.rawValue)?.rawValue?.trim();
            if (value) {
              handleDecoded(value);
              return;
            }
          } catch {
            // seguir con jsQR
          }
        }

        // 2) jsQR sobre recorte central del frame (mejor para QR pequeño del carnet)
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(width, height));
        const sw = Math.floor(width * scale);
        const sh = Math.floor(height * scale);
        // Recorte central (cuadrado) para favorecer el QR pequeño
        const cropSize = Math.floor(Math.min(sw, sh) * 0.85);
        const sx = Math.floor((sw - cropSize) / 2);
        const sy = Math.floor((sh - cropSize) / 2);
        const canvas = document.createElement("canvas");
        canvas.width = cropSize;
        canvas.height = cropSize;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(video, sx / scale, sy / scale, cropSize / scale, cropSize / scale, 0, 0, cropSize, cropSize);
        const imageData = ctx.getImageData(0, 0, cropSize, cropSize);
        const { default: jsQR } = await import("jsqr");
        const code = jsQR(imageData.data, cropSize, cropSize, { inversionAttempts: "attemptBoth" });
        if (code?.data) {
          handleDecoded(code.data);
        }
      } catch {
        // mantener escaneo
      } finally {
        detectBusyRef.current = false;
      }
    };

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Este navegador no permite acceso a cámara. Use el botón para subir una foto del QR.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) throw new Error("No se pudo inicializar el video.");
        video.srcObject = stream;
        video.setAttribute("playsinline", "true");
        video.muted = true;
        await video.play();
        if (!cancelled) {
          setStarting(false);
          // Escaneo cada 150 ms (BarcodeDetector + jsQR en paralelo por frame)
          timerRef.current = window.setInterval(() => {
            void scanFrame();
          }, 150);
          // primer intento inmediato
          void scanFrame();
        }
      } catch (e) {
        if (!cancelled) {
          setStarting(false);
          const msg = e instanceof Error ? e.message : "No se pudo iniciar la cámara.";
          if (/Permission|NotAllowed|denied/i.test(msg)) {
            setError("Permiso de cámara denegado. Autorice la cámara o use la opción “Tomar foto / Subir imagen del QR”.");
          } else if (/not found|Found/i.test(msg) || /DevicesNotFound/i.test(msg)) {
            setError("No se detectó una cámara. Use la opción “Tomar foto / Subir imagen del QR”.");
          } else {
            setError(`No se pudo iniciar la cámara: ${msg}`);
          }
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      stopAll();
    };
  }, [onDetected]);

  const handleFilePick = async (file: File | null) => {
    if (!file || handledRef.current) return;
    setDecodingPhoto(true);
    setError("");
    setStatus("Leyendo imagen del QR…");
    try {
      const decoded = await decodeImageFile(file);
      if (!decoded) {
        setError("No se pudo leer un código QR en la imagen. Asegúrese de que el QR del reverso esté nítido y bien iluminado.");
        setStatus("Buscando código QR...");
        return;
      }
      setLastRead(decoded);
      const parsed = extractRutFromText(decoded);
      if (!parsed) {
        setError(
          `QR leído, pero no se detectó un RUN válido. Contenido leído: "${decoded.slice(0, 220)}${decoded.length > 220 ? "…" : ""}"`
        );
        setStatus("Buscando código QR...");
        return;
      }
      handledRef.current = true;
      setStatus("RUN detectado. Completando datos…");
      // detener cámara si seguía activa
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }
      setTimeout(() => {
        if (mountedRef.current) onDetected(parsed);
      }, 200);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error al procesar la imagen.";
      setError(`No se pudo procesar la imagen: ${msg}`);
      setStatus("Buscando código QR...");
    } finally {
      setDecodingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Escanear QR de cédula"
    >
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
              Apunte la cámara al <span className="font-medium">código QR del reverso de su cédula</span>. El sistema extraerá su RUN real automáticamente.
            </p>
          </div>

          <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-300 aspect-square max-h-[340px] mx-auto">
            <video ref={videoRef} className="w-full h-full object-cover" playsInline muted autoPlay />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-[72%] h-[72%] rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.32)]" />
            </div>
            {(starting || decodingPhoto) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white bg-slate-900/70">
                <span className="size-8 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                <p className="text-sm">{decodingPhoto ? "Leyendo imagen…" : "Iniciando cámara…"}</p>
              </div>
            )}
          </div>

          <p className="mt-3 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <span className="inline-block size-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {status}
          </p>

          <div className="mt-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleFilePick(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={decodingPhoto}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#0B2545]/25 bg-white px-4 py-2.5 text-sm font-medium text-[#0B2545] hover:bg-[#0B2545]/[0.03] disabled:opacity-60"
            >
              <ImagePlus className="size-4" />
              Tomar foto / Subir imagen del QR
            </button>
            <p className="mt-2 text-[11px] text-slate-500 text-center">
              Recomendado si el QR pequeño no enfoca en la vista previa (iPhone/Android).
            </p>
          </div>

          {error && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 flex gap-3">
              <AlertCircle className="size-5 text-red-700 shrink-0 mt-0.5" />
              <p className="break-words">{error}</p>
            </div>
          )}

          {!error && lastRead && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex gap-3">
              <CheckCircle2 className="size-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-medium">QR leído. Verificando RUN…</p>
                <p className="mt-1 text-[11px] text-emerald-800/90 break-all">
                  Lectura QR: {lastRead.slice(0, 220)}{lastRead.length > 220 ? "…" : ""}
                </p>
              </div>
            </div>
          )}

          <p className="mt-4 text-[11px] text-slate-500 text-center">
            Compatible con QR de cédula chilena (Registro Civil / SIDIV). Se usa la cámara trasera para mejor enfoque.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function CarnetQrScanner({ open, onClose, onDetected }: Props) {
  if (!open) return null;
  return <CarnetQrScannerBody onClose={onClose} onDetected={onDetected} />;
}

export type { ScanResult };
