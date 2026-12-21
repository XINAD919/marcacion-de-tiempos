import {
  type AsistenciaRow, buildAsistenciaRow, incluirEnAsistencia, matchesEstadoAsistencia, summarizeAsistencia,
} from "@/lib/reportes/attendance";
import { type AsistenciaFilters, resolveDay } from "@/lib/reportes/asistenciaFilters";
import { type ConsolidadoFilters, type ConsolidadoMember, type ConsolidadoResult, buildConsolidado } from "@/lib/reportes/consolidado";
import { riesgoUmbral, splitCumplimiento } from "@/lib/reportes/cumplimiento";
import { dateOnlyToLocal } from "@/lib/reportes/dates";
import type { CumplimientoFilters } from "@/lib/reportes/filters";
import { type ReporteRow, type ReporteUser, buildReporteRow, sortByNombre } from "@/lib/reportes/rows";
import { getConfig } from "./config";
import { MARCACION_VALIDA } from "./marcacionValida";
import { prisma } from "./prisma";
import { PAGE_SIZE, type UsuarioFilters, whereFor } from "./usuarioService";
import type { AttendanceMark, WorkedTimeOptions } from "./workedTime";

type Scope = Pick<UsuarioFilters, "q" | "tipo" | "institucion" | "sede">;
/** Cumplimiento filtra además por estado de la persona (Asistencia tiene su propio `estado`, que no es este). */
type CumplimientoScope = Scope & Pick<UsuarioFilters, "estado">;

interface Loaded {
  users: ReporteUser[];
  /** Ids del catálogo por persona; aparte para no añadir campos a las filas de los demás reportes. */
  catalogIds: Map<string, { institucionId: number | null; sedeId: number | null }>;
  marksByUser: Map<string, AttendanceMark[]>;
  worked: WorkedTimeOptions;
  toleranciaMin: number;
}

function omitCatalogIds<T extends { institucionId: unknown; sedeId: unknown }>(user: T): Omit<T, "institucionId" | "sedeId"> {
  const { institucionId, sedeId, ...rest } = user;
  void institucionId; void sedeId;
  return rest;
}

async function load(scope: Scope, estado?: UsuarioFilters["estado"]): Promise<Loaded> {
  const where = whereFor({ q: scope.q, tipo: scope.tipo, institucion: scope.institucion, sede: scope.sede, estado });

  const [config, users, logs] = await Promise.all([
    getConfig(),
    prisma.user.findMany({
      where,
      select: {
        id: true, nombre: true, cedula: true,
        institucion: { select: { nombre: true } }, sede: { select: { nombre: true } },
        institucionId: true, sedeId: true,
        activo: true, horasRequeridas: true, horaInicio: true, fechaInicio: true, minutosPrevios: true,
        _count: { select: { embeddings: true } },
      },
    }),
    prisma.attendanceLog.findMany({
      where: { user: where, ...MARCACION_VALIDA },
      select: { userId: true, tipo: true, marcadoEn: true },
    }),
  ]);

  const marksByUser = new Map<string, AttendanceMark[]>();
  for (const { userId, tipo, marcadoEn } of logs) {
    const list = marksByUser.get(userId);
    if (list) list.push({ tipo, marcadoEn });
    else marksByUser.set(userId, [{ tipo, marcadoEn }]);
  }

  const catalogIds = new Map(users.map((u) => [u.id, { institucionId: u.institucionId, sedeId: u.sedeId }]));

  return {
    catalogIds,
    users: users.map(({ _count, fechaInicio, institucion, sede, ...user }) => ({
      ...omitCatalogIds(user),
      institucion: institucion?.nombre ?? null,
      sede: sede?.nombre ?? null,
      fechaInicio: fechaInicio ? dateOnlyToLocal(fechaInicio) : null,
      sinRostro: _count.embeddings === 0,
    })),
    marksByUser,
    worked: { maxDailyMs: config.jornadaMaximaHoras * 60 * 60 * 1000 },
    toleranciaMin: config.toleranciaLlegadaMin,
  };
}

function paginate<T>(rows: T[], requested: number | undefined) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, requested ?? 1), pages);
  return { rows: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), page, pages };
}

async function cumplimientoRows(scope: CumplimientoScope): Promise<ReporteRow[]> {
  const { users, marksByUser, worked } = await load(scope, scope.estado);
  return users.map((user) => buildReporteRow(user, marksByUser.get(user.id) ?? [], worked));
}

export async function getCumplimiento(filters: CumplimientoFilters) {
  const all = await cumplimientoRows(filters);
  const { enRiesgo, anillos, resto } = splitCumplimiento(all, riesgoUmbral(filters.riesgo));
  return { total: all.length, enRiesgo: enRiesgo.length, anillos, ...paginate(resto, filters.page), restoTotal: resto.length };
}

export async function listCumplimientoForExport(scope: CumplimientoScope): Promise<ReporteRow[]> {
  return sortByNombre(await cumplimientoRows(scope));
}

async function asistenciaRows(filters: AsistenciaFilters, now: Date): Promise<AsistenciaRow[]> {
  const day = resolveDay(filters, now);
  const { users, marksByUser, worked, toleranciaMin } = await load(filters);
  return users
    .map((user) => buildAsistenciaRow(user, marksByUser.get(user.id) ?? [], day, { worked, toleranciaMin }))
    .filter(incluirEnAsistencia);
}

export async function getAsistencia(filters: AsistenciaFilters, now: Date = new Date()) {
  const all = await asistenciaRows(filters, now);
  const filtered = sortByNombre(all.filter((row) => matchesEstadoAsistencia(row, filters.estado)));
  return { summary: summarizeAsistencia(all), total: filtered.length, ...paginate(filtered, filters.page) };
}

export async function listAsistenciaForExport(filters: AsistenciaFilters, now: Date = new Date()): Promise<AsistenciaRow[]> {
  const all = await asistenciaRows(filters, now);
  return sortByNombre(all.filter((row) => matchesEstadoAsistencia(row, filters.estado)));
}

async function consolidadoMembers(filters: ConsolidadoFilters): Promise<ConsolidadoMember[]> {
  const { users, catalogIds, marksByUser, worked } = await load(
    { tipo: filters.tipoInstitucion, institucion: filters.institucion, sede: filters.sede },
    filters.estado === "activos" ? "activo" : undefined
  );
  return users.map((user) => {
    const row = buildReporteRow(user, marksByUser.get(user.id) ?? [], worked);
    const ids = catalogIds.get(user.id);
    return {
      id: row.id, activo: row.activo,
      institucionId: ids?.institucionId ?? null, institucion: row.institucion,
      sedeId: ids?.sedeId ?? null, sede: row.sede,
      workedMs: row.workedMs, percent: row.percent, estado: row.estado,
    };
  });
}

/** Consolidado por institución o sede; las horas salen del mismo camino que Cumplimiento. */
export async function getConsolidado(filters: ConsolidadoFilters): Promise<ConsolidadoResult> {
  return buildConsolidado(await consolidadoMembers(filters), filters.agrupar);
}
