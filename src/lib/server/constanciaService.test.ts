import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getConstancia } from "./constanciaService";
import { MARCACION_VALIDA } from "./marcacionValida";
import { prisma } from "./prisma";
import { sumWorkedMs } from "./workedTime";

// Prefijo propio para no chocar con datos reales del entorno de desarrollo.
const PREFIX = "990091";
const HOUR = 60 * 60 * 1000;
let userId: string;

const at = (hhmm: string, day: string) => new Date(`${day}T${hhmm}:00`);

async function cleanup() {
  const users = await prisma.user.findMany({ where: { cedula: { startsWith: PREFIX } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.attendanceLog.updateMany({ where: { userId: { in: ids } }, data: { reemplazaAId: null } });
  await prisma.attendanceLog.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  await cleanup();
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
