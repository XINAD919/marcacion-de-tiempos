/**
 * Horas que una persona ya tenía antes de la app (las llevaban en papel).
 * Se guardan en minutos (`User.minutosPrevios`) y se suman a las acumuladas;
 * no tienen fecha, así que nunca cuentan en una jornada ni en un período.
 * Módulo puro: lo usan el formulario y su validación.
 */

const MAX_MINUTOS = 5000 * 60;
const FORMATO = "Escribe las horas como 126, 126,5 o 126:30";
const RANGO = "Las horas deben estar entre 0:01 y 5000";

export type HorasPreviasResult = { ok: true; minutos: number } | { ok: false; error: string };

/** "126", "126,5", "126.5" o "126:30" → minutos. */
export function parseHorasPrevias(raw: unknown): HorasPreviasResult {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return { ok: false, error: "Escribe cuántas horas tenía" };

  let minutos: number;
  const hhmm = /^(\d{1,5}):([0-5]\d)$/.exec(text);
  if (hhmm) minutos = Number(hhmm[1]) * 60 + Number(hhmm[2]);
  else if (/^\d{1,5}([.,]\d{1,2})?$/.test(text)) minutos = Math.round(Number(text.replace(",", ".")) * 60);
  else return { ok: false, error: FORMATO };

  if (minutos < 1 || minutos > MAX_MINUTOS) return { ok: false, error: RANGO };
  return { ok: true, minutos };
}

/** Minutos → lo que se precarga en el campo: "126" o "126:30" (vacío si no hay). */
export function formatHorasPrevias(minutos: number): string {
  if (minutos <= 0) return "";
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto === 0 ? String(horas) : `${horas}:${String(resto).padStart(2, "0")}`;
}
