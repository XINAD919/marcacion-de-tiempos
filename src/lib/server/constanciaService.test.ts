import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getConstancia, getConstanciasLote, MAX_CONSTANCIAS_LOTE } from "./constanciaService";
import { MARCACION_VALIDA } from "./marcacionValida";
import { prisma } from "./prisma";
import { sumWorkedMs } from "./workedTime";

// Prefijo propio para no chocar con datos reales del entorno de desarrollo.
const PREFIX = "990091";
const HOUR = 60 * 60 * 1000;
let userId: string;
let institucionId: number;
let sedeId: number;

const at = (hhmm: string, day: string) => new Date(`${day}T${hhmm}:00`);

async function cleanup() {
  const users = await prisma.user.findMany({ where: { cedula: { startsWith: PREFIX } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.attendanceLog.updateMany({ where: { userId: { in: ids } }, data: { reemplazaAId: null } });
  await prisma.attendanceLog.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.institucion.deleteMany({ where: { nombre: { startsWith: `Inst ${PREFIX}` } } });
  await prisma.sede.deleteMany({ where: { nombre: { startsWith: `Sede ${PREFIX}` } } });
}

beforeAll(async () => {
  await cleanup();
  institucionId = (await prisma.institucion.create({ data: { nombre: `Inst ${PREFIX}`, tipo: "universidad" } })).id;
  sedeId = (await prisma.sede.create({ data: { nombre: `Sede ${PREFIX}` } })).id;
  userId = (await prisma.user.create({
    data: { cedula: `${PREFIX}001`, nombre: "Prueba Constancia", tipo: "natural", horaInicio: "08:00", horaFin: "12:00" },
  })).id;
  const mk = (tipo: string, marcadoEn: Date, extra: object = {}) =>
    prisma.attendanceLog.create({ data: { userId, tipo, metodo: "face", deviceId: "t", marcadoEn, ...extra } });
  await mk("IN", at("08:00", "2026-03-02"));
  await mk("OUT", at("12:00", "2026-03-02"));
  await mk("IN", at("08:00", "2026-03-10"));
  await mk("OUT", at("10:00", "2026-03-10"), { metodo: "manual", motivo: "Olvidó marcar" });
  // Anulada: no debe contar.
  await mk("IN", at("08:00", "2026-03-11"), { anuladaEn: new Date() });

  // Dos personas más de la institución, fuera de orden alfabético de creación.
  const otra = async (cedula: string, nombre: string, sede?: number) => (await prisma.user.create({
    data: { cedula, nombre, tipo: "practicante", horasRequeridas: 100, institucionId, sedeId: sede, fechaInicio: new Date(Date.UTC(2026, 2, 1)) },
  })).id;
  const zeta = await otra(`${PREFIX}003`, "Zeta Lote");
  const alfa = await otra(`${PREFIX}002`, "Alfa Lote", sedeId);
  for (const id of [zeta, alfa]) {
    await prisma.attendanceLog.createMany({ data: [
      { userId: id, tipo: "IN", metodo: "face", deviceId: "t", marcadoEn: at("08:00", "2026-03-03") },
      { userId: id, tipo: "OUT", metodo: "face", deviceId: "t", marcadoEn: at("11:00", "2026-03-03") },
      { userId: id, tipo: "IN", metodo: "face", deviceId: "t", marcadoEn: at("08:00", "2026-03-04"), anuladaEn: new Date() },
    ] });
  }
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("getConstancia", () => {
  it("usuario desconocido: null", async () => {
    expect(await getConstancia("no-existe", {})).toBeNull();
  });

  it("solo cuenta marcaciones válidas, señala las manuales y el total coincide con sumWorkedMs", async () => {
    const c = await getConstancia(userId, { desde: "2026-03-01", hasta: "2026-03-31" });
    expect(c?.dias.map((d) => [d.fecha, d.manual])).toEqual([["2026-03-02", false], ["2026-03-10", true]]);
    expect(c?.periodoMs).toBe(6 * HOUR);
    const validas = await prisma.attendanceLog.findMany({ where: { userId, ...MARCACION_VALIDA } });
    expect(c?.totalMs).toBe(sumWorkedMs(validas, { maxDailyMs: 24 * HOUR }));
  });

  it("el período recorta los días pero no las horas acumuladas", async () => {
    const c = await getConstancia(userId, { desde: "2026-03-05", hasta: "2026-03-31" });
    expect(c?.dias).toHaveLength(1);
    expect(c?.periodoMs).toBe(2 * HOUR);
    expect(c?.totalMs).toBe(6 * HOUR);
  });
});

describe("getConstanciasLote", () => {
  const params = { desde: "2026-03-01", hasta: "2026-03-31" };
  const hoy = new Date("2026-04-01T10:00:00");

  it("sin institución ni sede: falta filtro, sin consultar personas", async () => {
    expect(await getConstanciasLote({ q: "Lote" }, params, hoy)).toEqual({ estado: "falta-filtro" });
  });

  it("una constancia por persona de la institución, ordenadas por nombre", async () => {
    const r = await getConstanciasLote({ institucion: institucionId }, params, hoy);
    expect(r.estado).toBe("ok");
    if (r.estado !== "ok") return;
    expect(r.constancias.map((c) => c.user.nombre)).toEqual(["Alfa Lote", "Zeta Lote"]);
    expect(r.constancias[0].periodoMs).toBe(3 * HOUR); // la marca anulada no cuenta
  });

  it("filtra también por sede", async () => {
    const r = await getConstanciasLote({ sede: sedeId }, params, hoy);
    expect(r.estado === "ok" && r.constancias.map((c) => c.user.nombre)).toEqual(["Alfa Lote"]);
  });

  it("cada constancia del lote es idéntica a la individual", async () => {
    const r = await getConstanciasLote({ institucion: institucionId }, params, hoy);
    if (r.estado !== "ok") throw new Error("se esperaba ok");
    for (const c of r.constancias) expect(c).toEqual(await getConstancia(c.user.id, params, hoy));
  });

  it("sin período, cada persona parte de su propia fecha de inicio", async () => {
    const r = await getConstanciasLote({ institucion: institucionId }, {}, hoy);
    if (r.estado !== "ok") throw new Error("se esperaba ok");
    expect(r.constancias[0].periodo.desde).toEqual(new Date(2026, 2, 1));
  });

  it("más personas que el máximo: demasiadas, con el conteo", async () => {
    expect(MAX_CONSTANCIAS_LOTE).toBe(300);
    expect(await getConstanciasLote({ institucion: institucionId }, params, hoy, 1)).toEqual({ estado: "demasiadas", total: 2, max: 1 });
  });

  it("filtro sin personas: ok y vacío", async () => {
    const r = await getConstanciasLote({ institucion: institucionId, q: "NadieAsi" }, params, hoy);
    expect(r).toEqual({ estado: "ok", constancias: [] });
  });
});

describe("constancia con horas previas a la app", () => {
  it("las previas van aparte: suman al total, no al período ni a los días", async () => {
    const id = (await prisma.user.create({
      data: { cedula: `${PREFIX}009`, nombre: "Prueba Previas", tipo: "natural", horaInicio: "08:00", horaFin: "12:00", minutosPrevios: 90 },
    })).id;
    await prisma.attendanceLog.createMany({ data: [
      { userId: id, tipo: "IN", metodo: "face", deviceId: "t", marcadoEn: at("08:00", "2026-03-02") },
      { userId: id, tipo: "OUT", metodo: "face", deviceId: "t", marcadoEn: at("12:00", "2026-03-02") },
    ] });
    const c = await getConstancia(id, { desde: "2026-03-01", hasta: "2026-03-31" });
    expect(c).toMatchObject({ previasMs: 1.5 * HOUR, periodoMs: 4 * HOUR, totalMs: 5.5 * HOUR });
    expect(c!.dias.reduce((t, d) => t + d.jornadaMs, 0)).toBe(4 * HOUR);
  });
});
