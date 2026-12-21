import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "@/lib/configRules";
import { registrarMarcacion, type UsuarioMarcacion } from "./marcacionService";
import { prisma } from "./prisma";

// Prefijo propio para no chocar con datos reales del entorno de desarrollo.
const PREFIX = "990088";
const HOUR = 60 * 60 * 1000;
let userId: string;
let user: UsuarioMarcacion;

async function cleanup() {
  const users = await prisma.user.findMany({ where: { cedula: { startsWith: PREFIX } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.attendanceLog.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  await cleanup();
  user = await prisma.user.create({
    data: { cedula: `${PREFIX}001`, nombre: "Prueba Marcacion", tipo: "natural", horaInicio: "08:00", horaFin: "12:00" },
    include: { institucion: { select: { nombre: true } }, sede: { select: { nombre: true } } },
  });
  userId = user.id;
});

beforeEach(async () => {
  await prisma.attendanceLog.deleteMany({ where: { userId } });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("registrarMarcacion con marcaciones anuladas", () => {
  it("ignora una entrada anulada al decidir el tipo de la siguiente marcación", async () => {
    await prisma.attendanceLog.create({
      data: { userId, tipo: "IN", metodo: "face", deviceId: "t", marcadoEn: new Date(), anuladaEn: new Date(), motivoAnulacion: "prueba" },
    });
    const result = await registrarMarcacion(user, DEFAULT_CONFIG, { metodo: "qr", confianza: null, deviceId: "t", kioskoId: null });
    expect(result).toMatchObject({ matched: true, tipo: "IN" });
  });

  it("no suma horas de una salida anulada en el acumulado del kiosko", async () => {
    // Reloj fijo a las 15:00 de hoy: las horas de la prueba son válidas a cualquier hora real.
    const hoy = (h: number) => new Date(new Date().setHours(h, 0, 0, 0));
    const ahora = hoy(15);
    vi.useFakeTimers({ toFake: ["Date"], now: ahora });
    try {
      // IN válida a las 12:00, OUT anulada a las 14:00.
      await prisma.attendanceLog.create({
        data: { userId, tipo: "IN", metodo: "face", deviceId: "t", marcadoEn: hoy(12) },
      });
      await prisma.attendanceLog.create({
        data: { userId, tipo: "OUT", metodo: "face", deviceId: "t", marcadoEn: hoy(14), anuladaEn: ahora, motivoAnulacion: "prueba" },
      });
      const result = await registrarMarcacion(user, DEFAULT_CONFIG, { metodo: "qr", confianza: null, deviceId: "t", kioskoId: null });
      expect(result).toMatchObject({ matched: true, tipo: "OUT" });
      expect((result as { acumuladoMs: number }).acumuladoMs).toBe(3 * HOUR);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("registrarMarcacion en paralelo", () => {
  const input = { metodo: "face", confianza: 0.3, deviceId: "t", kioskoId: null } as const;

  async function validasDeHoy() {
    const hoy = new Date(new Date().setHours(0, 0, 0, 0));
    return prisma.attendanceLog.findMany({
      where: { userId, marcadoEn: { gte: hoy }, anuladaEn: null },
      orderBy: { marcadoEn: "asc" },
    });
  }

  it("registra una sola ENTRADA aunque lleguen varias marcaciones a la vez", async () => {
    // Dos kioskos (o rostro + QR) que reconocen a la misma persona en el mismo instante.
    const results = await Promise.all(
      Array.from({ length: 6 }, () => registrarMarcacion(user, DEFAULT_CONFIG, input))
    );

    const logs = await validasDeHoy();
    expect(logs.map((log) => log.tipo)).toEqual(["IN"]);
    expect(results.filter((r) => "tipo" in r && r.tipo === "IN")).toHaveLength(1);
    // Las demás ven la entrada recién creada y se tratan como una salida demasiado pronto.
    expect(results.filter((r) => "bloqueado" in r && r.bloqueado === "salida-anticipada")).toHaveLength(5);
  });

  it("registra una sola SALIDA aunque lleguen varias marcaciones a la vez", async () => {
    await prisma.attendanceLog.create({
      data: { userId, tipo: "IN", metodo: "face", deviceId: "t", marcadoEn: new Date(Date.now() - 1000) },
    });
    // Sin tiempo mínimo, la segunda marcación en carrera sería una nueva ENTRADA.
    const config = { ...DEFAULT_CONFIG, minMinutosAntesSalidaNatural: 0 };

    await Promise.all(Array.from({ length: 6 }, () => registrarMarcacion(user, config, input)));

    const tipos = (await validasDeHoy()).map((log) => log.tipo);
    // Alternan siempre: nunca dos iguales seguidas.
    expect(tipos.every((tipo, i) => tipo === (i % 2 === 0 ? "IN" : "OUT"))).toBe(true);
    expect(tipos.length).toBe(7);
  });
});

describe("registrarMarcacion con horas previas a la app", () => {
  it("la salida suma las previas al acumulado, no a la jornada del día", async () => {
    const hoy = (h: number) => new Date(new Date().setHours(h, 0, 0, 0));
    vi.useFakeTimers({ toFake: ["Date"], now: hoy(15) });
    try {
      await prisma.attendanceLog.create({ data: { userId, tipo: "IN", metodo: "face", deviceId: "t", marcadoEn: hoy(12) } });
      const conPrevias = { ...user, minutosPrevios: 10 * 60 };
      const result = await registrarMarcacion(conPrevias, DEFAULT_CONFIG, { metodo: "qr", confianza: null, deviceId: "t", kioskoId: null });
      expect(result).toMatchObject({ matched: true, tipo: "OUT", jornadaMs: 3 * HOUR, acumuladoMs: 13 * HOUR });
    } finally {
      vi.useRealTimers();
    }
  });
});
