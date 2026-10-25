/**
 * Constancia de horas de un practicante: período, detalle día a día y filas
 * del Excel. Módulo puro (sin Prisma): se prueba sin base de datos. Las horas
 * salen de `sumWorkedMs`, la misma función de Cumplimiento.
 */

import { marcasPorDia } from "@/lib/marcaciones/dias";
import { formatTime, parseDayParam, startOfDay, toDayParam } from "@/lib/reportes/dates";
import { buildHref, toQuery } from "@/lib/reportes/href";
import { msToHours } from "@/lib/reportes/progress";
import { type Filters, parseUsuarioFilters } from "@/lib/usuarios/filters";
import { sumWorkedMs, type WorkedTimeOptions } from "@/lib/server/workedTime";

export interface MarcaConstancia {
  tipo: string;
  metodo: string;
  marcadoEn: Date;
}

export interface Periodo {
  desde: Date;
  hasta: Date;
}

/** `clave` sale de la marca que abre el tramo: única aunque dos tramos digan lo mismo. */
export interface Tramo {
  clave: string;
  texto: string;
}

export interface DiaConstancia {
  /** Día local, "YYYY-MM-DD". */
  fecha: string;
  tramos: Tramo[];
  jornadaMs: number;
  /** Algún tramo del día lo registró coordinación a mano. */
  manual: boolean;
}

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  return text ? text : undefined;
}

/**
 * Período de la constancia. Por defecto: desde la fecha de inicio (o la primera
 * marcación) hasta hoy. Una fecha inválida o un rango invertido vuelven a esos valores.
 */
export function resolvePeriodo(
  params: SearchParams,
  base: { fechaInicio: Date | null; primeraMarca: Date | null; hoy: Date }
): Periodo {
  const hasta0 = startOfDay(base.hoy);
  const desde0 = base.fechaInicio
    ? startOfDay(base.fechaInicio)
    : base.primeraMarca ? startOfDay(base.primeraMarca) : hasta0;

  const desde = parseDayParam(first(params.desde)) ?? desde0;
  const hasta = parseDayParam(first(params.hasta)) ?? hasta0;
  return desde.getTime() > hasta.getTime() ? { desde: desde0, hasta: hasta0 } : { desde, hasta };
}

/** Tramos «08:00 – 12:00» de un día; una entrada sin salida queda «08:00 – sin salida». */
function tramosDelDia(marcas: MarcaConstancia[]): Tramo[] {
  const tramos: Tramo[] = [];
  const clave = (tipo: string, en: Date) => `${tipo}-${en.getTime()}`;
  let abierta: Date | null = null;
  for (const marca of marcas) {
    if (marca.tipo === "IN") {
      if (abierta) tramos.push({ clave: clave("IN", abierta), texto: `${formatTime(abierta)} – sin salida` });
      abierta = marca.marcadoEn;
    } else if (marca.tipo === "OUT") {
      tramos.push(abierta
        ? { clave: clave("IN", abierta), texto: `${formatTime(abierta)} – ${formatTime(marca.marcadoEn)}` }
        : { clave: clave("OUT", marca.marcadoEn), texto: `sin entrada – ${formatTime(marca.marcadoEn)}` });
      abierta = null;
    }
  }
  if (abierta) tramos.push({ clave: clave("IN", abierta), texto: `${formatTime(abierta)} – sin salida` });
  return tramos;
}

/** Detalle día a día dentro del período (extremos incluidos) y el total de horas de esos días. */
export function buildDiasConstancia(
  marcas: MarcaConstancia[],
  periodo: Periodo,
  worked: WorkedTimeOptions
): { dias: DiaConstancia[]; workedMs: number } {
  const desde = toDayParam(periodo.desde);
  const hasta = toDayParam(periodo.hasta);
  const dias: DiaConstancia[] = [];

  for (const [fecha, delDia] of [...marcasPorDia(marcas).entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (fecha < desde || fecha > hasta) continue;
    dias.push({
      fecha,
      tramos: tramosDelDia(delDia),
      jornadaMs: sumWorkedMs(delDia, worked),
      manual: delDia.some((m) => m.metodo === "manual"),
    });
  }
  return { dias, workedMs: dias.reduce((total, d) => total + d.jornadaMs, 0) };
}

/** Filas del Excel: una por día. */
export function constanciaExportRows(dias: DiaConstancia[]): Record<string, string | number>[] {
  return dias.map((dia) => ({
    Fecha: dia.fecha,
    Tramos: dia.tramos.map((t) => t.texto).join(" · "),
    "Jornada (h)": msToHours(dia.jornadaMs, 2),
    "Registrada por coordinación": dia.manual ? "Sí" : "No",
  }));
}

/** Filtros del selector de personas: los mismos de Cumplimiento, sin riesgo. */
export type ConstanciaFilters = Pick<Filters, "q" | "tipo" | "institucion" | "sede"> & { page?: number };

export const CONSTANCIAS_PATH = "/admin/reportes/constancias";
export const CONSTANCIAS_ORDER = ["q", "tipo", "institucion", "sede", "page"] as const;

export function parseConstanciaFilters(params: SearchParams): ConstanciaFilters {
  const page = Number(first(params.page));
  const { q, tipo, institucion, sede } = parseUsuarioFilters(params);
  return { q, tipo, institucion, sede, page: Number.isInteger(page) && page > 0 ? page : 1 };
}

export function constanciasHref(current: ConstanciaFilters, changes: Partial<ConstanciaFilters>): string {
  return buildHref(CONSTANCIAS_PATH, { ...current }, { ...changes }, { order: CONSTANCIAS_ORDER });
}

export const CONSTANCIAS_LOTE_PATH = `${CONSTANCIAS_PATH}/lote`;
const LOTE_ORDER = ["q", "tipo", "institucion", "sede"] as const;

/** Enlace a las constancias en lote con los filtros de la lista (sin página). */
export function constanciasLoteHref(filters: ConstanciaFilters, periodo?: { desde?: string; hasta?: string }): string {
  const query = toQuery({ ...filters, ...periodo }, { order: [...LOTE_ORDER, "desde", "hasta"] });
  return query ? `${CONSTANCIAS_LOTE_PATH}?${query}` : CONSTANCIAS_LOTE_PATH;
}

/** Enlace a la constancia de una persona; el período solo viaja si se eligió. */
export function constanciaHref(userId: string, periodo?: { desde?: string; hasta?: string }): string {
  const query = new URLSearchParams();
  if (periodo?.desde) query.set("desde", periodo.desde);
  if (periodo?.hasta) query.set("hasta", periodo.hasta);
  const text = query.toString();
  return `${CONSTANCIAS_PATH}/${userId}${text ? `?${text}` : ""}`;
}

export function constanciaExportHref(userId: string, periodo: Periodo): string {
  return `/api/reportes/constancias/${userId}/export?desde=${toDayParam(periodo.desde)}&hasta=${toDayParam(periodo.hasta)}`;
}
