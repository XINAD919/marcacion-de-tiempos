import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getConsolidado, getCumplimiento, listCumplimientoForExport } from "./reporteService";
import { prisma } from "./prisma";

// Prefijo propio para no chocar con datos reales del entorno de desarrollo.
const PREFIX = "990092";
const HOUR = 60 * 60 * 1000;
let institucionId: number;
let sedeId: number;

function dia(daysAgo: number, h: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, 0, 0, 0);
  return d;
}

async function cleanup() {
  const users = await prisma.user.findMany({ where: { cedula: { startsWith: PREFIX } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.attendanceLog.updateMany({ where: { userId: { in: ids } }, data: { reemplazaAId: null } });
  await prisma.attendanceLog.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.institucion.deleteMany({ where: { nombre: { startsWith: PREFIX } } });
  await prisma.sede.deleteMany({ where: { nombre: { startsWith: PREFIX } } });
}

beforeAll(async () => {
  await cleanup();
  institucionId = (await prisma.institucion.create({ data: { nombre: `${PREFIX} Inst`, tipo: "colegio" } })).id;
  sedeId = (await prisma.sede.create({ data: { nombre: `${PREFIX} Sede` } })).id;
  const base = { institucionId, sedeId, horaInicio: "08:00", horaFin: "12:00" };
  const a = await prisma.user.create({ data: { cedula: `${PREFIX}001`, nombre: `${PREFIX} Ana`, horasRequeridas: 40, ...base } });
  await prisma.user.create({ data: { cedula: `${PREFIX}002`, nombre: `${PREFIX} Beto`, horasRequeridas: 40, activo: false, ...base } });
  for (const tipo of ["IN", "OUT"] as const) {
    await prisma.attendanceLog.create({
      data: { userId: a.id, tipo, metodo: "face", deviceId: "t", marcadoEn: dia(1, tipo === "IN" ? 8 : 12) },
    });
  }
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("getConsolidado", () => {
  it("solo activos: cuenta a Ana y no a Beto", async () => {
    const { grupos } = await getConsolidado({ agrupar: "institucion", institucion: institucionId, estado: "activos" });
    expect(grupos).toHaveLength(1);
    expect(grupos[0]).toMatchObject({ id: institucionId, activos: 1, workedMs: 4 * HOUR, enCurso: 1, enRiesgo: 1, avancePromedio: 10 });
  });

  it("con inactivos: Beto no cuenta como activo ni en ningún estado", async () => {
    const { grupos } = await getConsolidado({ agrupar: "sede", sede: sedeId, estado: "todos" });
    expect(grupos[0]).toMatchObject({ id: sedeId, activos: 1, enCurso: 1, workedMs: 4 * HOUR });
  });

  it("el tipo de institución filtra", async () => {
    const { grupos } = await getConsolidado({ agrupar: "institucion", tipoInstitucion: "universidad", institucion: institucionId, estado: "todos" });
    expect(grupos).toHaveLength(0);
  });
});

describe("getCumplimiento (comportamiento previo)", () => {
  it("la fila de la persona sembrada no cambia y no trae campos nuevos", async () => {
    const [row] = (await listCumplimientoForExport({ institucion: institucionId })).filter((r) => r.nombre.endsWith("Ana"));
    expect(row).toMatchObject({ workedMs: 4 * HOUR, percent: 10, estado: "en-curso", institucion: `${PREFIX} Inst`, sede: `${PREFIX} Sede` });
    expect(row).not.toHaveProperty("institucionId");
    expect(row).not.toHaveProperty("sedeId");
    const page = await getCumplimiento({ institucion: institucionId, riesgo: "0" });
    expect(page.total).toBe(2);
  });
});

describe("getCumplimiento con estado", () => {
  it("estado activo deja fuera a los inactivos, en pantalla y en el Excel", async () => {
    const page = await getCumplimiento({ institucion: institucionId, estado: "activo", riesgo: "0" });
    expect(page.total).toBe(1);
    const rows = await listCumplimientoForExport({ institucion: institucionId, estado: "activo" });
    expect(rows.map((r) => r.nombre)).toEqual([`${PREFIX} Ana`]);
  });

  it("estado inactivo muestra solo a los inactivos", async () => {
    const rows = await listCumplimientoForExport({ institucion: institucionId, estado: "inactivo" });
    expect(rows.map((r) => r.nombre)).toEqual([`${PREFIX} Beto`]);
  });
});

describe("horas previas a la app", () => {
  it("Cumplimiento y Consolidado suman las previas a las marcadas", async () => {
    const inst = (await prisma.institucion.create({ data: { nombre: `${PREFIX} Inst Previas`, tipo: "colegio" } })).id;
    const carla = await prisma.user.create({
      data: { cedula: `${PREFIX}010`, nombre: `${PREFIX} Carla`, horasRequeridas: 40, minutosPrevios: 36 * 60, institucionId: inst, sedeId },
    });
    for (const tipo of ["IN", "OUT"] as const) {
      await prisma.attendanceLog.create({
        data: { userId: carla.id, tipo, metodo: "face", deviceId: "t", marcadoEn: dia(1, tipo === "IN" ? 8 : 12) },
      });
    }
    const [row] = await listCumplimientoForExport({ institucion: inst });
    expect(row).toMatchObject({ workedMs: 40 * HOUR, percent: 100, remainingMs: 0, estado: "completado" });
    const consolidado = await getConsolidado({ agrupar: "institucion", institucion: inst, estado: "activos" });
    expect(consolidado.grupos[0]).toMatchObject({ workedMs: 40 * HOUR, completados: 1 });
  });
});
