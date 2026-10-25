import { TIPOS_INSTITUCION, type TipoInstitucion } from "@/lib/catalogo/institucion";
import { cumplimientoHref } from "./filters";
import { type Params, buildHref, toQuery } from "./href";
import { type EstadoReporte, msToHours } from "./progress";

/** Lo mínimo de cada persona que el consolidado necesita (sale de `ReporteRow`). */
export interface ConsolidadoMember {
  id: string;
  activo: boolean;
  institucionId: number | null;
  institucion: string | null;
  sedeId: number | null;
  sede: string | null;
  workedMs: number;
  percent: number | null;
  estado: EstadoReporte;
}

export type Agrupar = "institucion" | "sede";

/** En riesgo: avance estrictamente menor a este porcentaje (AGENTS.md › Progreso de horas). */
export const RIESGO_PERCENT = 25;

export interface ConsolidadoGrupo {
  /** Null en el grupo «Sin institución» / «Sin sede». */
  id: number | null;
  nombre: string;
  activos: number;
  workedMs: number;
  /** Promedio entero de quienes tienen meta; null si nadie la tiene. */
  avancePromedio: number | null;
  enCurso: number;
  porFinalizar: number;
  completados: number;
  enRiesgo: number;
}

export interface ConsolidadoResult {
  grupos: ConsolidadoGrupo[];
  totales: ConsolidadoGrupo;
}

interface Acc extends ConsolidadoGrupo { sumPercent: number; conMeta: number }

const SIN_GRUPO: Record<Agrupar, string> = { institucion: "Sin institución", sede: "Sin sede" };

function empty(id: number | null, nombre: string): Acc {
  return { id, nombre, activos: 0, workedMs: 0, avancePromedio: null, enCurso: 0, porFinalizar: 0, completados: 0, enRiesgo: 0, sumPercent: 0, conMeta: 0 };
}

function add(acc: Acc, m: ConsolidadoMember) {
  if (m.activo) acc.activos += 1;
  acc.workedMs += m.workedMs;
  if (m.estado === "en-curso") acc.enCurso += 1;
  else if (m.estado === "por-finalizar") acc.porFinalizar += 1;
  else if (m.estado === "completado") acc.completados += 1;
  if (m.percent !== null) {
    acc.conMeta += 1;
    acc.sumPercent += m.percent;
    if (m.percent < RIESGO_PERCENT) acc.enRiesgo += 1;
  }
}

function finish({ sumPercent, conMeta, ...grupo }: Acc): ConsolidadoGrupo {
  return { ...grupo, avancePromedio: conMeta === 0 ? null : Math.round(sumPercent / conMeta) };
}

/** Agrupa, promedia y totaliza. Puro: sin base de datos. */
export function buildConsolidado(members: ConsolidadoMember[], agrupar: Agrupar): ConsolidadoResult {
  const groups = new Map<number | null, Acc>();
  const total = empty(null, "Total");
  for (const m of members) {
    const id = agrupar === "institucion" ? m.institucionId : m.sedeId;
    const nombre = (agrupar === "institucion" ? m.institucion : m.sede) ?? SIN_GRUPO[agrupar];
    let acc = groups.get(id);
    if (!acc) {
      acc = empty(id, nombre);
      groups.set(id, acc);
    }
    add(acc, m);
    add(total, m);
  }
  const named = [...groups.values()].filter((g) => g.id !== null)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const sin = groups.get(null);
  return { grupos: [...named, ...(sin ? [sin] : [])].map(finish), totales: finish(total) };
}

/** Filas de Excel: una por grupo y la de totales; el avance va como número. */
export function consolidadoExportRows(
  { grupos, totales }: ConsolidadoResult, agrupar: Agrupar
): Record<string, string | number>[] {
  const columna = agrupar === "institucion" ? "Institución" : "Sede";
  return [...grupos, totales].map((g) => ({
    [columna]: g.nombre,
    Activos: g.activos,
    "Horas acumuladas": msToHours(g.workedMs, 2),
    "Avance promedio (%)": g.avancePromedio ?? "",
    "En curso": g.enCurso,
    "Por finalizar": g.porFinalizar,
    Completados: g.completados,
    "En riesgo": g.enRiesgo,
  }));
}

export interface ConsolidadoFilters {
  agrupar: Agrupar;
  tipoInstitucion?: TipoInstitucion;
  sede?: number;
  institucion?: number;
  /** «activos» (por defecto) o «todos» (incluye inactivos). */
  estado: "activos" | "todos";
}

type SearchParams = Record<string, string | string[] | undefined>;

export const CONSOLIDADO_PATH = "/admin/reportes/consolidado";
export const CONSOLIDADO_ORDER = ["agrupar", "tipoInstitucion", "sede", "institucion", "estado"] as const;
export const CONSOLIDADO_DEFAULTS = { agrupar: "institucion", estado: "activos" };
const EXPORT_PATH = "/api/reportes/consolidado/export";

function first(value: string | string[] | undefined): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  return text ? text : undefined;
}

function positiveInt(value: string | undefined): number | undefined {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

export function parseConsolidadoFilters(params: SearchParams): ConsolidadoFilters {
  const tipo = first(params.tipoInstitucion);
  return {
    agrupar: first(params.agrupar) === "sede" ? "sede" : "institucion",
    tipoInstitucion: (TIPOS_INSTITUCION as readonly string[]).includes(tipo ?? "") ? (tipo as TipoInstitucion) : undefined,
    sede: positiveInt(first(params.sede)),
    institucion: positiveInt(first(params.institucion)),
    estado: first(params.estado) === "todos" ? "todos" : "activos",
  };
}

export function consolidadoHref(current: ConsolidadoFilters, changes: Partial<ConsolidadoFilters>): string {
  return buildHref(CONSOLIDADO_PATH, { ...current }, { ...changes }, { order: CONSOLIDADO_ORDER, defaults: CONSOLIDADO_DEFAULTS });
}

export function consolidadoExportHref(filters: ConsolidadoFilters): string {
  const query = toQuery({ ...filters } as Params, { order: CONSOLIDADO_ORDER, defaults: CONSOLIDADO_DEFAULTS });
  return query ? `${EXPORT_PATH}?${query}` : EXPORT_PATH;
}

/**
 * Enlace de un grupo a Cumplimiento con los mismos filtros del consolidado, para que
 * la lista que se abre sume lo mismo que la fila. El grupo «Sin …» (id null) no enlaza.
 */
export function cumplimientoHrefDeGrupo(id: number | null, filters: ConsolidadoFilters): string | null {
  if (id === null) return null;
  return cumplimientoHref({}, {
    tipo: filters.tipoInstitucion,
    institucion: filters.agrupar === "institucion" ? id : filters.institucion,
    sede: filters.agrupar === "sede" ? id : filters.sede,
    estado: filters.estado === "activos" ? "activo" : undefined,
  });
}
