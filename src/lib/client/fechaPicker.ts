/**
 * Lógica de los selectores de fecha (`DatePicker`, `DateRangePicker`). El valor
 * viaja como "YYYY-MM-DD", igual que los campos que reemplazan.
 */
import { MESES_CORTOS, addDays, formatDayShort, parseDayParam, toDayParam } from "@/lib/reportes/dates";

const ESCRITA = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;

/** Lo que se escribe (5/10/2026, 5-10-2026, 2026-10-05) → "YYYY-MM-DD", o null. */
export function parseFechaEscrita(texto: string): string | null {
  const limpio = texto.trim();
  const match = ESCRITA.exec(limpio);
  const iso = match ? `${match[3]}-${match[2]!.padStart(2, "0")}-${match[1]!.padStart(2, "0")}` : limpio;
  return parseDayParam(iso) ? iso : null;
}

/** "2026-10-05" → "Lun 5 oct 2026". */
export function formatFecha(iso: string): string {
  const date = parseDayParam(iso);
  if (!date) return "";
  const corta = formatDayShort(date);
  return `${corta.charAt(0).toUpperCase()}${corta.slice(1)} ${date.getFullYear()}`;
}

/** "1 – 15 oct 2026", "28 sep – 3 oct 2026" o "28 dic 2025 – 3 ene 2026". */
export function formatRango(desdeIso: string, hastaIso: string): string {
  const desde = parseDayParam(desdeIso);
  const hasta = parseDayParam(hastaIso);
  const dia = (d: Date) => `${d.getDate()} ${MESES_CORTOS[d.getMonth()]} ${d.getFullYear()}`;
  if (!desde) return "";
  if (!hasta) return `Desde ${dia(desde)}`;
  if (desdeIso === hastaIso) return dia(desde);
  if (desde.getFullYear() !== hasta.getFullYear()) return `${dia(desde)} – ${dia(hasta)}`;
  const inicio = desde.getMonth() === hasta.getMonth() ? `${desde.getDate()}` : `${desde.getDate()} ${MESES_CORTOS[desde.getMonth()]}`;
  return `${inicio} – ${dia(hasta)}`;
}

export interface PresetRango {
  label: string;
  desde: string;
  hasta: string;
}

/** Atajos del rango; «Desde su inicio» solo cuando se conoce la fecha de inicio. */
export function presetsRango(hoy: Date, inicio?: string): PresetRango[] {
  const dia = toDayParam(hoy);
  const year = hoy.getFullYear();
  const month = hoy.getMonth();
  const presets: PresetRango[] = [
    { label: "Hoy", desde: dia, hasta: dia },
    { label: "Últimos 7 días", desde: toDayParam(addDays(hoy, -6)), hasta: dia },
    { label: "Este mes", desde: toDayParam(new Date(year, month, 1)), hasta: dia },
    { label: "Mes pasado", desde: toDayParam(new Date(year, month - 1, 1)), hasta: toDayParam(new Date(year, month, 0)) },
  ];
  if (inicio && parseDayParam(inicio)) presets.push({ label: "Desde su inicio", desde: inicio, hasta: dia });
  return presets;
}
