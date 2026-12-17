import { dateOnlyToLocal } from "@/lib/reportes/dates";
import {
  type ConstanciaFilters, type DiaConstancia, type MarcaConstancia, type Periodo,
  buildDiasConstancia, resolvePeriodo,
} from "@/lib/reportes/constancia";
import { getConfig } from "./config";
import { MARCACION_VALIDA } from "./marcacionValida";
import { prisma } from "./prisma";
import { PAGE_SIZE, whereFor } from "./usuarioService";
import { accumulatedMs, type WorkedTimeOptions } from "./workedTime";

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
      id: true, nombre: true, cedula: true, tipo: true, horasRequeridas: true, minutosPrevios: true,
      institucion: { select: { nombre: true } }, sede: { select: { nombre: true } },
    },
  });
  const logs = await prisma.attendanceLog.findMany({
    where: { userId: { in: users.map((u) => u.id) }, ...MARCACION_VALIDA },
    select: { userId: true, tipo: true, marcadoEn: true },
  });

  const worked: WorkedTimeOptions = { maxDailyMs: config.jornadaMaximaHoras * HOUR_MS };
  const rows: ConstanciaListRow[] = users.map(({ institucion, sede, minutosPrevios, ...user }) => ({
    ...user,
    institucion: institucion?.nombre ?? null,
    sede: sede?.nombre ?? null,
    workedMs: accumulatedMs(minutosPrevios, logs.filter((l) => l.userId === user.id), worked),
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
  /** Horas de antes de la app: no tienen fecha, van aparte del período. */
  previasMs: number;
  /** Horas acumuladas totales (previas incluidas), como las muestra Cumplimiento. */
  totalMs: number;
}

type UserConstancia = NonNullable<Awaited<ReturnType<typeof findUserConstancia>>>;
type Params = Record<string, string | string[] | undefined>;

const USER_SELECT = {
  id: true, nombre: true, cedula: true, tipo: true, horasRequeridas: true, fechaInicio: true, minutosPrevios: true,
  institucion: { select: { nombre: true } }, sede: { select: { nombre: true } },
} as const;

function findUserConstancia(userId: string) {
  return prisma.user.findUnique({ where: { id: userId }, select: USER_SELECT });
}

/** Única forma de armar una constancia: la usan la individual y el lote, así no divergen. */
function armarConstancia(
  user: UserConstancia,
  logs: MarcaConstancia[],
  params: Params,
  hoy: Date,
  worked: WorkedTimeOptions
): Constancia {
  const fechaInicio = user.fechaInicio ? dateOnlyToLocal(user.fechaInicio) : null;
  const periodo = resolvePeriodo(params, { fechaInicio, primeraMarca: logs[0]?.marcadoEn ?? null, hoy });
  const { dias, workedMs } = buildDiasConstancia(logs, periodo, worked);
  return {
    user: {
      id: user.id, nombre: user.nombre, cedula: user.cedula, tipo: user.tipo,
      institucion: user.institucion?.nombre ?? null, sede: user.sede?.nombre ?? null,
      fechaInicio, horasRequeridas: user.horasRequeridas,
    },
    periodo, dias, periodoMs: workedMs,
    previasMs: user.minutosPrevios * 60 * 1000,
    totalMs: accumulatedMs(user.minutosPrevios, logs, worked),
  };
}

export async function getConstancia(userId: string, params: Params, hoy: Date = new Date()): Promise<Constancia | null> {
  const [user, config, logs] = await Promise.all([
    findUserConstancia(userId),
    getConfig(),
    prisma.attendanceLog.findMany({
      where: { userId, ...MARCACION_VALIDA },
      orderBy: { marcadoEn: "asc" },
      select: { tipo: true, metodo: true, marcadoEn: true },
    }),
  ]);
  if (!user) return null;
  return armarConstancia(user, logs, params, hoy, { maxDailyMs: config.jornadaMaximaHoras * HOUR_MS });
}

export const MAX_CONSTANCIAS_LOTE = 300;

export type ConstanciasLote =
  | { estado: "falta-filtro" }
  | { estado: "demasiadas"; total: number; max: number }
  | { estado: "ok"; constancias: Constancia[] };

/** Todas las constancias de una institución o sede; el mismo armado que la individual. */
export async function getConstanciasLote(
  filters: ConstanciaFilters,
  params: Params,
  hoy: Date = new Date(),
  max: number = MAX_CONSTANCIAS_LOTE
): Promise<ConstanciasLote> {
  if (!filters.institucion && !filters.sede) return { estado: "falta-filtro" };
  const where = whereFor({ q: filters.q, tipo: filters.tipo, institucion: filters.institucion, sede: filters.sede });

  const total = await prisma.user.count({ where });
  if (total > max) return { estado: "demasiadas", total, max };
  if (total === 0) return { estado: "ok", constancias: [] };

  // Los registros se leen por la relación, nunca con `userId in [...]` (límite de 2.100 parámetros de SQL Server).
  const [config, users, logs] = await Promise.all([
    getConfig(),
    prisma.user.findMany({ where, orderBy: [{ nombre: "asc" }, { id: "asc" }], select: USER_SELECT }),
    prisma.attendanceLog.findMany({
      where: { user: where, ...MARCACION_VALIDA },
      orderBy: { marcadoEn: "asc" },
      select: { userId: true, tipo: true, metodo: true, marcadoEn: true },
    }),
  ]);

  const porPersona = new Map<string, MarcaConstancia[]>();
  for (const { userId, ...marca } of logs) {
    const lista = porPersona.get(userId);
    if (lista) lista.push(marca);
    else porPersona.set(userId, [marca]);
  }

  const worked: WorkedTimeOptions = { maxDailyMs: config.jornadaMaximaHoras * HOUR_MS };
  return { estado: "ok", constancias: users.map((u) => armarConstancia(u, porPersona.get(u.id) ?? [], params, hoy, worked)) };
}
