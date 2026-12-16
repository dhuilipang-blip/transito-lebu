/**
 * Utilidades de fechas hábiles para Chile.
 * Feriados considerados: fijos nacionales + algunos móviles comunes (aproximación por año).
 * Para producción se recomienda sincronizar con una fuente oficial.
 */

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function easterSunday(year: number): Date {
  // Algoritmo de Meeus/Jones/Butcher
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March,4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

function normalizeHoliday(d: Date): Date[] {
  // En Chile algunos feriados se mueven a lunes (ley 19.668 / 20.983)
  // Simplificación: 29 junio, 12 octubre, 20 agosto se mueven al lunes más cercano si caen mar-jue/vie
  const day = d.getDay(); // 0=dom
  if (day === 2 || day === 3 || day === 4) {
    // move to previous monday? ley says move to monday of that week when Tue/Wed/Thu? actually:
    // if Tue/Wed/Thu -> Monday of same week; if Fri -> next Monday
    const delta = 1 - day; // to Monday
    return [addDays(d, delta)];
  }
  if (day === 5) {
    return [addDays(d, 3)]; // to next Monday
  }
  return [d];
}

export function getChileanHolidays(year: number): Set<string> {
  const holidays = new Set<string>();
  const add = (d: Date) => holidays.add(toISODate(d));
  const addFixed = (month: number, day: number) => add(new Date(year, month - 1, day));

  // Fijos
  addFixed(1, 1);   // Año Nuevo
  addFixed(5, 1);   // Día del Trabajo
  addFixed(5, 21);  // Glorias Navales
  addFixed(6, 20);  // Día de los Pueblos Indígenas (solsticio, aprox; 2024+ fijo 20 jun)
  addFixed(7, 16);  // Virgen del Carmen
  addFixed(8, 15);  // Asunción
  addFixed(9, 18);  // Independencia
  addFixed(9, 19);  // Glorias del Ejército
  addFixed(10, 31); // Iglesias Evangélicas
  addFixed(11, 1);  // Todos los Santos
  addFixed(12, 8);  // Inmaculada Concepción
  addFixed(12, 25); // Navidad

  // Móviles (ley Emiliani)
  normalizeHoliday(new Date(year, 5, 29)).forEach(add);  // San Pedro y San Pablo (29 jun) - month 6 => index 5
  normalizeHoliday(new Date(year, 9, 12)).forEach(add);  // Encuentro de Dos Mundos (12 oct) - month 10 => index 9

  // Feriados regionales/comunes no nacionales no se incluyen salvo impacto local.
  // Lebu (Biobío) no tiene feriado regional adicional fijo nacional.

  // Semana Santa (viernes santo y sábado santo)
  const easter = easterSunday(year);
  add(addDays(easter, -2)); // Viernes Santo
  add(addDays(easter, -1)); // Sábado Santo

  // Feriados irrenunciables típicos adicionales: 18 y 19 sept ya incluidos.
  return holidays;
}

export function isWeekend(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 6;
}

export function isHoliday(d: Date): boolean {
  const set = getChileanHolidays(d.getFullYear());
  return set.has(toISODate(d));
}

export function isBusinessDay(d: Date): boolean {
  return !isWeekend(d) && !isHoliday(d);
}

export function nextBusinessDays(count: number, from?: Date): string[] {
  const result: string[] = [];
  const start = from ? new Date(from) : new Date();
  start.setHours(0, 0, 0, 0);
  // start from tomorrow
  let cursor = addDays(start, 1);
  let guard = 0;
  while (result.length < count && guard < 365) {
    if (isBusinessDay(cursor)) {
      result.push(toISODate(cursor));
    }
    cursor = addDays(cursor, 1);
    guard++;
  }
  return result;
}

export function formatDateLong(iso: string): string {
  const d = fromISODate(iso);
  return d.toLocaleDateString("es-CL", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
