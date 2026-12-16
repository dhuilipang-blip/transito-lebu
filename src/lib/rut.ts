/**
 * Utilidades para RUT chileno.
 * Validación real con algoritmo Módulo 11 y formateo automático.
 */

export function cleanRut(value: string): string {
  return value.replace(/[^0-9kK]/g, "").toUpperCase();
}

export function formatRut(value: string): string {
  const cleaned = cleanRut(value);
  if (cleaned.length === 0) return "";
  if (cleaned.length === 1) return cleaned;

  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);

  // Limitar cuerpo a 8 dígitos (RUTs válidos)
  const limitedBody = body.slice(0, 8);
  const formattedBody = limitedBody.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formattedBody}-${dv}`;
}

export function computeDv(body: string): string {
  let sum = 0;
  let multiplier = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body[i], 10) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const remainder = 11 - (sum % 11);
  if (remainder === 11) return "0";
  if (remainder === 10) return "K";
  return String(remainder);
}

export function isValidRut(value: string): boolean {
  const cleaned = cleanRut(value);
  if (cleaned.length < 2) return false;

  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);

  if (!/^\d{7,8}$/.test(body)) return false;
  if (!/^[0-9K]$/.test(dv)) return false;

  // Rechazar cuerpos con todos los dígitos iguales (ej: 11.111.111-1)
  if (/^(\d)\1+$/.test(body)) return false;

  const expected = computeDv(body);
  return dv === expected;
}

export function rutToDb(value: string): string {
  // Formato normalizado para almacenamiento: 12345678-9
  const cleaned = cleanRut(value);
  if (cleaned.length < 2) return cleaned;
  return `${cleaned.slice(0, -1)}-${cleaned.slice(-1)}`;
}
