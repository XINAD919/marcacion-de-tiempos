import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EN_LINEA_MS } from "@/lib/kioskos";
import {
  conteoKioskosPorSede,
  guardarKiosko,
  identificarKiosko,
  listKioskos,
} from "./kioskoService";
import { prisma } from "./prisma";

// TEST-NET-2: rango reservado para documentación, nunca es un kiosko real.
const IP = (n: number) => `198.51.100.${n}`;
const SEDE = "Sede de Prueba Kioskos";
const SEDE_INACTIVA = "Sede Inactiva de Prueba Kioskos";
let sedeId: number;
let sedeInactivaId: number;

async function cleanup() {
  await prisma.kiosko.deleteMany({ where: { ip: { startsWith: "198.51.100." } } });
}

beforeAll(async () => {
  await cleanup();
  sedeId = (await prisma.sede.upsert({ where: { nombre: SEDE }, create: { nombre: SEDE }, update: { activa: true } })).id;
  sedeInactivaId = (
    await prisma.sede.upsert({
      where: { nombre: SEDE_INACTIVA },
      create: { nombre: SEDE_INACTIVA, activa: false },
      update: { activa: false },
    })
  ).id;
});

beforeEach(cleanup);

afterAll(async () => {
  await cleanup();
  await prisma.sede.deleteMany({ where: { nombre: { in: [SEDE, SEDE_INACTIVA] } } });
});

describe("identificarKiosko", () => {
  it("crea un kiosko sin registrar la primera vez que ve una IP", async () => {
    const kiosko = await identificarKiosko(IP(1));
    expect(kiosko).toMatchObject({ numero: null, sede: null });

    const fila = await prisma.kiosko.findUniqueOrThrow({ where: { ip: IP(1) } });
    expect(fila).toMatchObject({ id: kiosko.id, numero: null, sedeId: null });
  });

  it("devuelve el mismo kiosko y actualiza su última actividad", async () => {
    const antes = new Date("2026-11-14T08:00:00Z");
    const despues = new Date("2026-11-14T09:30:00Z");
    const primero = await identificarKiosko(IP(2), antes);
    const segundo = await identificarKiosko(IP(2), despues);

    expect(segundo.id).toBe(primero.id);
    const fila = await prisma.kiosko.findUniqueOrThrow({ where: { ip: IP(2) } });
    expect(fila.detectadoEn).toEqual(antes);
    expect(fila.ultimaActividad).toEqual(despues);
  });

  it("no duplica el kiosko si llegan dos peticiones a la vez", async () => {
    const [a, b] = await Promise.all([identificarKiosko(IP(3)), identificarKiosko(IP(3))]);
    expect(a.id).toBe(b.id);
    expect(await prisma.kiosko.count({ where: { ip: IP(3) } })).toBe(1);
  });

  it("trae número y sede cuando ya está registrado", async () => {
    const { id } = await identificarKiosko(IP(4));
    await prisma.kiosko.update({ where: { id }, data: { numero: 4, sedeId } });
    expect(await identificarKiosko(IP(4))).toEqual({ id, numero: 4, sede: SEDE });
  });
});

describe("guardarKiosko", () => {
  it("asigna número y sede", async () => {
    const { id } = await identificarKiosko(IP(10));
    expect(await guardarKiosko(id, { numero: 7, sedeId })).toEqual({ ok: true });
    expect(await prisma.kiosko.findUniqueOrThrow({ where: { id } })).toMatchObject({ numero: 7, sedeId });
  });

  it("no deja repetir un número de otro kiosko, pero sí volver a guardar el propio", async () => {
    const a = await identificarKiosko(IP(11));
    const b = await identificarKiosko(IP(12));
    await guardarKiosko(a.id, { numero: 8, sedeId: null });

    expect(await guardarKiosko(b.id, { numero: 8, sedeId: null })).toEqual({
      ok: false,
      errors: { numero: "Ya hay un kiosko con el número 8." },
    });
    expect(await guardarKiosko(a.id, { numero: 8, sedeId })).toEqual({ ok: true });
    expect((await prisma.kiosko.findUniqueOrThrow({ where: { id: b.id } })).numero).toBeNull();
  });

  it("rechaza una sede inactiva o inexistente, salvo la que el kiosko ya tenía", async () => {
    const { id } = await identificarKiosko(IP(13));
    const error = { ok: false, errors: { sedeId: "Elige una sede activa de la lista." } };
    expect(await guardarKiosko(id, { numero: 9, sedeId: sedeInactivaId })).toEqual(error);
    expect(await guardarKiosko(id, { numero: 9, sedeId: 999_999_999 })).toEqual(error);

    await prisma.kiosko.update({ where: { id }, data: { sedeId: sedeInactivaId } });
    expect(await guardarKiosko(id, { numero: 9, sedeId: sedeInactivaId })).toEqual({ ok: true });
  });

  it("avisa si el kiosko ya no existe", async () => {
    expect(await guardarKiosko(999_999_999, { numero: 1, sedeId: null })).toEqual({
      ok: false,
      message: "Este kiosko ya no existe. Recarga la página.",
    });
  });
});

describe("listKioskos y conteoKioskosPorSede", () => {
  it("lista los registrados por número y luego los sin registrar, con su estado", async () => {
    const ahora = new Date();
    const viejo = new Date(ahora.getTime() - EN_LINEA_MS - 1000);
    const k2 = await identificarKiosko(IP(20), ahora);
    const k1 = await identificarKiosko(IP(21), viejo);
    const sinRegistrar = await identificarKiosko(IP(22), ahora);
    await guardarKiosko(k2.id, { numero: 902, sedeId });
    await guardarKiosko(k1.id, { numero: 901, sedeId });

    const filas = (await listKioskos(ahora)).filter((fila) => fila.ip.startsWith("198.51.100."));
    expect(filas.map((fila) => [fila.ip, fila.numero, fila.sedeNombre, fila.enLinea])).toEqual([
      [IP(21), 901, SEDE, false],
      [IP(20), 902, SEDE, true],
      [IP(22), null, null, true],
    ]);
    expect(filas[2].id).toBe(sinRegistrar.id);

    const conteo = await conteoKioskosPorSede(ahora);
    expect(conteo.get(sedeId)).toEqual({ total: 2, enLinea: 1 });
  });
});
