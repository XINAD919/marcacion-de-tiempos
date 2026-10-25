/**
 * Auditoría de correcciones: arma la lista de eventos de coordinación
 * (registros manuales, anulaciones, correcciones, restauraciones y
 * reasignaciones) a partir de las filas de `attendance_logs`. Módulo puro,
 * sin Prisma: se prueba sin base de datos.
 */

import { formatDayShort, formatTime } from "@/lib/reportes/dates";
import { type Params, buildHref, toQuery } from "@/lib/reportes/href";

export type AccionAuditoria = "registrar-entrada" | "registrar-salida" | "corregir" | "restaurar" | "reasignar" | "anular";

export const ACCIONES_AUDITORIA: readonly AccionAuditoria[] = [
  "registrar-entrada", "registrar-salida", "corregir", "anular", "restaurar", "reasignar",
];

export const ACCION_LABEL: Record<AccionAuditoria, string> = {
  "registrar-entrada": "Registró entrada",
  "registrar-salida": "Registró salida",
  corregir: "Corrigió la hora",
  anular: "Anuló",
  restaurar: "Restauró",
  reasignar: "Reasignó",
};

/** La fila original que una copia de coordinación sustituye. */
export interface AuditOriginal {
  userId: string;
  userNombre: string;
  tipo: string;
  marcadoEn: Date;
  anuladaEn: Date | null;
}

/** Fila de `attendance_logs` con lo que la auditoría necesita (manuales y anuladas). */
export interface AuditRow {
  id: string;
  userId: string;
  userNombre: string;
  userCedula: string;
  tipo: string;
  marcadoEn: Date;
  metodo: string;
  accion: string | null;
  registradaEn: Date | null;
  motivo: string | null;
  registradoPorId: string | null;
  registradoPorNombre: string | null;
  anuladaEn: Date | null;
  anuladaPorId: string | null;
  anuladaPorNombre: string | null;
  motivoAnulacion: string | null;
  reemplazaAId: string | null;
  reemplazaA: AuditOriginal | null;
}

export interface AuditMarca {
  tipo: string;
  marcadoEn: Date;
  persona: string;
}

export interface AuditEvent {
  id: string;
  accion: AccionAuditoria;
  /** Cuándo se registró; null si es una fila anterior a la migración y no se puede saber. */
  fecha: Date | null;
  persona: { id: string; nombre: string; cedula: string };
  adminId: string | null;
  admin: string | null;
  motivo: string | null;
  anterior: AuditMarca | null;
  nuevo: AuditMarca | null;
  deducida: boolean;
}

const ACCIONES_GUARDADAS: readonly string[] = ["registrar-entrada", "registrar-salida", "corregir", "restaurar", "reasignar"];

/** Acción de una fila manual: la guardada o, en filas viejas, la que se deduce de su original. */
function accionDe(row: AuditRow): { accion: AccionAuditoria; deducida: boolean } {
  if (row.accion && ACCIONES_GUARDADAS.includes(row.accion)) return { accion: row.accion as AccionAuditoria, deducida: false };
  const original = row.reemplazaA;
  if (!row.reemplazaAId || !original) {
    return { accion: row.tipo === "IN" ? "registrar-entrada" : "registrar-salida", deducida: true };
  }
  if (original.userId !== row.userId) return { accion: "reasignar", deducida: true };
  if (original.marcadoEn.getTime() !== row.marcadoEn.getTime()) return { accion: "corregir", deducida: true };
  return { accion: "restaurar", deducida: true };
}

const marcaDe = (row: AuditRow): AuditMarca => ({ tipo: row.tipo, marcadoEn: row.marcadoEn, persona: row.userNombre });

const personaDe = (row: AuditRow) => ({ id: row.userId, nombre: row.userNombre, cedula: row.userCedula });

/** Hora de la marca que cambió, para ordenar los eventos sin fecha de registro. */
const diaDe = (e: AuditEvent) => (e.nuevo ?? e.anterior)?.marcadoEn.getTime() ?? 0;

export function buildAuditEvents(rows: AuditRow[]): AuditEvent[] {
  const manuales = rows.filter((r) => r.metodo === "manual");
  const derivadas = new Map(manuales.map((r) => [r.id, accionDe(r)]));

  // Anular + copia en la misma transacción es una sola acción (corregir o reasignar), no dos.
  const parteDeCopia = new Set<string>();
  for (const r of manuales) {
    const d = derivadas.get(r.id)!;
    if (r.reemplazaAId && (d.accion === "corregir" || d.accion === "reasignar")) parteDeCopia.add(r.reemplazaAId);
  }

  const events: AuditEvent[] = [];
  for (const r of manuales) {
    const { accion, deducida } = derivadas.get(r.id)!;
    const original = r.reemplazaA;
    events.push({
      id: r.id,
      accion,
      fecha: deducida
        ? (accion === "corregir" || accion === "reasignar" ? (original?.anuladaEn ?? null) : null)
        : r.registradaEn,
      persona: personaDe(r),
      adminId: r.registradoPorId,
      admin: r.registradoPorNombre,
      motivo: r.motivo,
      anterior: original ? { tipo: original.tipo, marcadoEn: original.marcadoEn, persona: original.userNombre } : null,
      nuevo: marcaDe(r),
      deducida,
    });
  }
  for (const r of rows) {
    if (!r.anuladaEn || parteDeCopia.has(r.id)) continue;
    events.push({
      id: `anular-${r.id}`,
      accion: "anular",
      fecha: r.anuladaEn,
      persona: personaDe(r),
      adminId: r.anuladaPorId,
      admin: r.anuladaPorNombre,
      motivo: r.motivoAnulacion,
      anterior: marcaDe(r),
      nuevo: null,
      deducida: false,
    });
  }

  return events.sort((a, b) => {
    if (a.fecha && b.fecha) return b.fecha.getTime() - a.fecha.getTime();
    if (a.fecha) return -1;
    if (b.fecha) return 1;
    return diaDe(b) - diaDe(a);
  });
}

// --- Filtros ---------------------------------------------------------------

export type PeriodoAuditoria = "7d" | "30d" | "semestre" | "todo";

export const PERIODOS_AUDITORIA: { value: PeriodoAuditoria; label: string }[] = [
  { value: "7d", label: "Últimos 7 días" },
  { value: "30d", label: "Últimos 30 días" },
  { value: "semestre", label: "Este semestre" },
  { value: "todo", label: "Todo" },
];

export interface AuditoriaFilters {
  periodo: PeriodoAuditoria;
  admin?: string;
  accion?: AccionAuditoria;
  q?: string;
  page: number;
}

type SearchParams = Record<string, string | string[] | undefined>;

export const AUDITORIA_PATH = "/admin/reportes/auditoria";
export const AUDITORIA_ORDER = ["periodo", "admin", "accion", "q", "page"] as const;
export const AUDITORIA_DEFAULTS = { periodo: "30d" };
const EXPORT_PATH = "/api/reportes/auditoria/export";

function first(value: string | string[] | undefined): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  return text ? text : undefined;
}

export function parseAuditoriaFilters(params: SearchParams): AuditoriaFilters {
  const periodo = first(params.periodo);
  const accion = first(params.accion);
  const page = Number(first(params.page));
  return {
    periodo: PERIODOS_AUDITORIA.some((p) => p.value === periodo) ? (periodo as PeriodoAuditoria) : "30d",
    admin: first(params.admin),
    accion: (ACCIONES_AUDITORIA as readonly string[]).includes(accion ?? "") ? (accion as AccionAuditoria) : undefined,
    q: first(params.q),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function auditoriaHref(current: AuditoriaFilters, changes: Partial<AuditoriaFilters>): string {
  return buildHref(AUDITORIA_PATH, { ...current }, { ...changes }, { order: AUDITORIA_ORDER, defaults: AUDITORIA_DEFAULTS });
}

export function auditoriaExportHref(filters: AuditoriaFilters): string {
  const query = toQuery({ ...filters, page: undefined } as Params, { order: AUDITORIA_ORDER, defaults: AUDITORIA_DEFAULTS });
  return query ? `${EXPORT_PATH}?${query}` : EXPORT_PATH;
}

function desdeDe(periodo: PeriodoAuditoria, now: Date): Date | null {
  const hoy = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (periodo === "7d") return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 6);
  if (periodo === "30d") return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 29);
  if (periodo === "semestre") return new Date(now.getFullYear(), now.getMonth() < 6 ? 0 : 6, 1);
  return null;
}

const plano = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** El período se mide sobre la fecha de registro: sin fecha conocida, solo aparece en «Todo». */
export function filterAuditEvents(events: AuditEvent[], filters: AuditoriaFilters, now: Date): AuditEvent[] {
  const desde = desdeDe(filters.periodo, now);
  const q = filters.q ? plano(filters.q) : null;
  return events.filter((e) => {
    if (desde && (!e.fecha || e.fecha < desde)) return false;
    if (filters.admin && e.adminId !== filters.admin) return false;
    if (filters.accion && e.accion !== filters.accion) return false;
    if (q && !plano(e.persona.nombre).includes(q) && !e.persona.cedula.includes(q)) return false;
    return true;
  });
}

// --- Resúmenes -------------------------------------------------------------

export interface ConteoAuditoria {
  id: string;
  nombre: string;
  total: number;
}

export interface ResumenAuditoria {
  porAdmin: ConteoAuditoria[];
  porPersona: ConteoAuditoria[];
}

function contar(items: { id: string; nombre: string }[]): ConteoAuditoria[] {
  const map = new Map<string, ConteoAuditoria>();
  for (const { id, nombre } of items) {
    const actual = map.get(id) ?? { id, nombre, total: 0 };
    actual.total += 1;
    map.set(id, actual);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

/** Correcciones por administrador y las 5 personas con más correcciones. */
export function summarizeAudit(events: AuditEvent[]): ResumenAuditoria {
  return {
    porAdmin: contar(events.map((e) => ({ id: e.adminId ?? "sin-admin", nombre: e.admin ?? "Sin administrador" }))),
    porPersona: contar(events.map((e) => ({ id: e.persona.id, nombre: e.persona.nombre }))).slice(0, 5),
  };
}

// --- Presentación ----------------------------------------------------------

const TIPO_LABEL: Record<string, string> = { IN: "Entrada", OUT: "Salida" };

function textoMarca(marca: AuditMarca | null, conPersona: boolean): string {
  if (!marca) return "—";
  const base = `${TIPO_LABEL[marca.tipo] ?? marca.tipo} ${formatTime(marca.marcadoEn)}`;
  return conPersona ? `${base} de ${marca.persona}` : base;
}

/** «Antes» y «Después» como texto; en una reasignación cada lado lleva el nombre de la persona. */
export function describirCambio(e: AuditEvent): { antes: string; despues: string } {
  const conPersona = e.accion === "reasignar";
  return { antes: textoMarca(e.anterior, conPersona), despues: textoMarca(e.nuevo, conPersona) };
}

/** Día que se marcó (el de la marca afectada), p. ej. «lun 14 sep». */
export function diaMarcado(e: AuditEvent): string {
  const marca = e.nuevo ?? e.anterior;
  return marca ? formatDayShort(marca.marcadoEn) : "—";
}

export function formatFechaAuditoria(fecha: Date | null): string {
  return fecha ? `${formatDayShort(fecha)} ${formatTime(fecha)}` : "—";
}

export function auditoriaExportRows(events: AuditEvent[]): Record<string, string>[] {
  return events.map((e) => {
    const { antes, despues } = describirCambio(e);
    return {
      Fecha: formatFechaAuditoria(e.fecha),
      Persona: e.persona.nombre,
      Cédula: e.persona.cedula,
      Acción: e.deducida ? `${ACCION_LABEL[e.accion]} (deducida)` : ACCION_LABEL[e.accion],
      Administrador: e.admin ?? "",
      Motivo: e.motivo ?? "",
      "Día marcado": diaMarcado(e),
      Antes: antes,
      Después: despues,
    };
  });
}
