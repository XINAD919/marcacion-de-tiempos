/**
 * Lógica del selector de hora (`TimePicker`). El valor viaja siempre como
 * "HH:mm" en 24 h, igual que los campos que reemplaza; lo de 12 h es solo
 * para mostrar y editar.
 */
import { HHMM } from "@/lib/usuarios/userInput";

export type Periodo = "am" | "pm";

export interface PartesHora {
  hora12: number;
  minuto: number;
  periodo: Periodo;
}

const MINUTOS_DIA = 24 * 60;

const pad = (n: number) => String(n).padStart(2, "0");

function desdeMinutos(total: number): string {
  const enDia = ((total % MINUTOS_DIA) + MINUTOS_DIA) % MINUTOS_DIA;
  return `${pad(Math.floor(enDia / 60))}:${pad(enDia % 60)}`;
}

function aMinutos(hhmm: string): number | null {
  const match = HHMM.exec(hhmm);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function partesDeHora(hhmm: string): PartesHora | null {
  const total = aMinutos(hhmm);
  if (total === null) return null;
  const hora24 = Math.floor(total / 60);
  return { hora12: hora24 % 12 || 12, minuto: total % 60, periodo: hora24 < 12 ? "am" : "pm" };
}

/** Suma (o resta) minutos dando la vuelta al día: 23:59 + 1 = 00:00. */
export function sumarMinutos(hhmm: string, delta: number): string {
  return desdeMinutos((aMinutos(hhmm) ?? 0) + delta);
}

function aHHmm({ hora12, minuto, periodo }: PartesHora): string {
  return `${pad((hora12 % 12) + (periodo === "pm" ? 12 : 0))}:${pad(minuto)}`;
}

/** Cambia la hora (1–12) y deja el minuto y el periodo como estaban. */
export function conHora12(hhmm: string, hora12: number): string {
  const partes = partesDeHora(hhmm) ?? { hora12: 12, minuto: 0, periodo: "am" };
  return aHHmm({ ...partes, hora12 });
}

export function conMinuto(hhmm: string, minuto: number): string {
  const partes = partesDeHora(hhmm) ?? { hora12: 12, minuto: 0, periodo: "am" };
  return aHHmm({ ...partes, minuto });
}

export function cambiarPeriodo(hhmm: string, periodo: Periodo): string {
  const partes = partesDeHora(hhmm) ?? { hora12: 12, minuto: 0, periodo: "am" };
  return aHHmm({ ...partes, periodo });
}

const ESCRITA = /^(\d{1,2})(?:[:.h](\d{2}))?\s*(?:([ap])\.?\s*m?\.?)?$/;

/**
 * Lo que se escribe en el campo → "HH:mm", o null. Acepta 8, 8:07, 807, 1730,
 * 8.07 y los sufijos am / a. m. / pm / p. m.
 */
export function parseHoraEscrita(texto: string): string | null {
  const limpio = texto.trim().toLowerCase();
  const compacto = /^\d{3,4}$/.test(limpio) ? `${limpio.slice(0, -2)}:${limpio.slice(-2)}` : limpio;
  const match = ESCRITA.exec(compacto);
  if (!match) return null;
  const hora = Number(match[1]);
  const minuto = Number(match[2] ?? 0);
  if (minuto > 59) return null;
  const sufijo = match[3];
  if (!sufijo) return hora <= 23 ? desdeMinutos(hora * 60 + minuto) : null;
  if (hora < 1 || hora > 12) return null;
  return aHHmm({ hora12: hora, minuto, periodo: sufijo === "p" ? "pm" : "am" });
}

/** "08:07" → "8:07 a. m."; vacío si no hay hora. */
export function formatHora(hhmm: string): string {
  const partes = partesDeHora(hhmm);
  if (!partes) return "";
  return `${partes.hora12}:${pad(partes.minuto)} ${partes.periodo === "am" ? "a. m." : "p. m."}`;
}
