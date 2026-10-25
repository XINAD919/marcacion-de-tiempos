import { dateOnlyToLocal } from "@/lib/reportes/dates";
import {
  type ConstanciaFilters, type DiaConstancia, type Periodo,
  buildDiasConstancia, resolvePeriodo,
} from "@/lib/reportes/constancia";
import { getConfig } from "./config";
import { MARCACION_VALIDA } from "./marcacionValida";
import { prisma } from "./prisma";
import { PAGE_SIZE, whereFor } from "./usuarioService";
import { sumWorkedMs, type WorkedTimeOptions } from "./workedTime";

const HOUR_MS = 60 * 60 * 1000;

export interface ConstanciaListRow {
  id: string;
  nombre: string;
  cedula: string;
  tipo: string;
  institucion: string | null;
  sede: string | null;
  horasRequeridas: number;
  workedMs: number;
}

/** Personas para elegir una constancia, con sus horas cumplidas (misma cuenta de Cumplimiento). */
export async function listConstanciaPersonas(filters: ConstanciaFilters) {
  const where = whereFor({ q: filters.q, tipo: filters.tipo, institucion: filters.institucion, sede: filters.sede });
  const [config, total] = await Promise.all([getConfig(), prisma.user.count({ where })]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, filters.page ?? 1), pages);

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ nombre: "asc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true, nombre: true, cedula: true, tipo: true, horasRequeridas: true,
      institucion: { select: { nombre: true } }, sede: { select: { nombre: true } },
    },
  });
  const logs = await prisma.attendanceLog.findMany({
    where: { userId: { in: users.map((u) => u.id) }, ...MARCACION_VALIDA },
    select: { userId: true, tipo: true, marcadoEn: true },
  });

  const worked: WorkedTimeOptions = { maxDailyMs: config.jornadaMaximaHoras * HOUR_MS };
  const rows: ConstanciaListRow[] = users.map(({ institucion, sede, ...user }) => ({
    ...user,
    institucion: institucion?.nombre ?? null,
    sede: sede?.nombre ?? null,
    workedMs: sumWorkedMs(logs.filter((l) => l.userId === user.id), worked),
  }));
  return { rows, total, page, pages };
}

export interface Constancia {
  user: {
    id: string; nombre: string; cedula: string; tipo: string;
    institucion: string | null; sede: string | null;
    fechaInicio: Date | null; horasRequeridas: number;
  };
  periodo: Periodo;
  dias: DiaConstancia[];
  /** Horas de los días del período. */
  periodoMs: number;
  /** Horas acumuladas totales, como las muestra Cumplimiento. */
  totalMs: number;
}

export async function getConstancia(
  userId: string,
  params: Record<string, string | string[] | undefined>,
  hoy: Date = new Date()
): Promise<Constancia | null> {
  const [user, config, logs] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, nombre: true, cedula: true, tipo: true, horasRequeridas: true, fechaInicio: true,
        institucion: { select: { nombre: true } }, sede: { select: { nombre: true } },
      },
    }),
    getConfig(),
    prisma.attendanceLog.findMany({
      where: { userId, ...MARCACION_VALIDA },
      orderBy: { marcadoEn: "asc" },
      select: { tipo: true, metodo: true, marcadoEn: true },
    }),
  ]);
  if (!user) return null;

  const worked: WorkedTimeOptions = { maxDailyMs: config.jornadaMaximaHoras * HOUR_MS };
  const fechaInicio = user.fechaInicio ? dateOnlyToLocal(user.fechaInicio) : null;
  const periodo = resolvePeriodo(params, { fechaInicio, primeraMarca: logs[0]?.marcadoEn ?? null, hoy });
  const { dias, workedMs } = buildDiasConstancia(logs, periodo, worked);

  return {
    user: {
      id: user.id, nombre: user.nombre, cedula: user.cedula, tipo: user.tipo,
      institucion: user.institucion?.nombre ?? null, sede: user.sede?.nombre ?? null,
      fechaInicio, horasRequeridas: user.horasRequeridas,
    },
    periodo, dias, periodoMs: workedMs, totalMs: sumWorkedMs(logs, worked),
  };
}
