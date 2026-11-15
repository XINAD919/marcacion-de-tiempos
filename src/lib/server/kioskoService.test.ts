import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { EN_LINEA_MS } from "@/lib/kioskos";
import {
  conteoKioskosPorSede,
  darDeBajaKiosko,
  guardarKiosko,
  identificarKiosko,
  listKioskos,
  listKioskosDadosDeBaja,
  origenMarcacion,
} from "./kioskoService";
import { prisma } from "./prisma";

// TEST-NET-2: rango reservado para documentación, nunca es un kiosko real.
const IP = (n: number) => `198.51.100.${n}`;
const SEDE = "Sede de Prueba Kioskos";
const SEDE_INACTIVA = "Sede Inactiva de Prueba Kioskos";
let sedeId: number;
let sedeInactivaId: number;

// Solo las IPs de este archivo: otras pruebas usan otras del mismo rango.
const IPS_DE_ESTE_ARCHIVO = Array.from({ length: 40 }, (_, n) => IP(n));

async function cleanup() {
  await prisma.kiosko.deleteMany({ where: { ip: { in: IPS_DE_ESTE_ARCHIVO } } });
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

describe("origenMarcacion", () => {
  it("usa la IP del proxy como deviceId y el kiosko de esa IP", async () => {
    const origen = await origenMarcacion(new Headers({ "x-forwarded-for": `10.0.0.1, ${IP(5)}` }));
    const kiosko = await prisma.kiosko.findUniqueOrThrow({ where: { ip: IP(5) } });
    expect(origen).toEqual({ deviceId: IP(5), kioskoId: kiosko.id });
  });

  it("sin IP la marcación sigue, sin kiosko", async () => {
    expect(await origenMarcacion(new Headers())).toEqual({ deviceId: "sin-ip", kioskoId: null });
  });

  it("si identificar el kiosko falla, la marcación sigue con la IP y sin kiosko", async () => {
    const espia = vi.spyOn(prisma.kiosko, "upsert").mockRejectedValueOnce(new Error("se cayó la conexión"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await origenMarcacion(new Headers({ "x-forwarded-for": IP(6) }))).toEqual({
        deviceId: IP(6),
        kioskoId: null,
      });
      expect(error).toHaveBeenCalled();
    } finally {
      espia.mockRestore();
      error.mockRestore();
    }
  });
});

describe("guardarKiosko frente a una baja simultánea", () => {
  it("no reactiva un kiosko que se dio de baja mientras se guardaba", async () => {
    const { id } = await identificarKiosko(IP(38));
    await prisma.kiosko.update({ where: { id }, data: { dadoDeBajaEn: new Date() } });
    // Lo que vio guardarKiosko al empezar: todavía activo.
    const espia = vi.spyOn(prisma.kiosko, "findUnique").mockResolvedValueOnce({ sedeId: null, dadoDeBajaEn: null } as never);
    try {
      expect(await guardarKiosko(id, { numero: 38, sedeId: null })).toEqual({
        ok: false,
        message: "Este kiosko ya no existe. Recarga la página.",
      });
    } finally {
      espia.mockRestore();
    }
    const fila = await prisma.kiosko.findUniqueOrThrow({ where: { id } });
    expect(fila.numero).toBeNull();
    expect(fila.dadoDeBajaEn).not.toBeNull();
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

    const filas = (await listKioskos(ahora)).filter((fila) => IPS_DE_ESTE_ARCHIVO.includes(fila.ip));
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

describe("darDeBajaKiosko", () => {
  const YA_NO_EXISTE = { ok: false, message: "Este kiosko ya no existe. Recarga la página." };

  it("marca la fecha de baja sin borrar la fila ni tocar número y sede", async () => {
    const { id } = await identificarKiosko(IP(30));
    await guardarKiosko(id, { numero: 930, sedeId });
    const baja = new Date("2026-11-14T10:00:00Z");

    expect(await darDeBajaKiosko(id, baja)).toEqual({ ok: true });
    expect(await prisma.kiosko.findUniqueOrThrow({ where: { id } })).toMatchObject({
      dadoDeBajaEn: baja,
      numero: 930,
      sedeId,
    });
  });

  it("es idempotente: dar de baja otra vez no cambia la fecha", async () => {
    const { id } = await identificarKiosko(IP(31));
    const primera = new Date("2026-11-14T10:00:00Z");
    await darDeBajaKiosko(id, primera);

    expect(await darDeBajaKiosko(id, new Date("2026-11-14T11:00:00Z"))).toEqual({ ok: true });
    expect((await prisma.kiosko.findUniqueOrThrow({ where: { id } })).dadoDeBajaEn).toEqual(primera);
  });

  it("avisa si el kiosko ya no existe", async () => {
    expect(await darDeBajaKiosko(999_999_999)).toEqual(YA_NO_EXISTE);
  });

  it("deja libre su número para otro kiosko", async () => {
    const viejo = await identificarKiosko(IP(32));
    const nuevo = await identificarKiosko(IP(33));
    await guardarKiosko(viejo.id, { numero: 932, sedeId: null });
    await darDeBajaKiosko(viejo.id);

    expect(await guardarKiosko(nuevo.id, { numero: 932, sedeId })).toEqual({ ok: true });
    expect((await prisma.kiosko.findUniqueOrThrow({ where: { id: nuevo.id } })).numero).toBe(932);
  });

  it("un kiosko dado de baja no se puede guardar", async () => {
    const { id } = await identificarKiosko(IP(34));
    await darDeBajaKiosko(id);

    expect(await guardarKiosko(id, { numero: 934, sedeId: null })).toEqual(YA_NO_EXISTE);
    expect((await prisma.kiosko.findUniqueOrThrow({ where: { id } })).numero).toBeNull();
  });

  it("sale de la lista, de los conteos de sede y pasa a la lista de dados de baja", async () => {
    const ahora = new Date();
    const activo = await identificarKiosko(IP(35), ahora);
    const retirado = await identificarKiosko(IP(36), ahora);
    await guardarKiosko(activo.id, { numero: 935, sedeId });
    await guardarKiosko(retirado.id, { numero: 936, sedeId });
    const baja = new Date("2026-11-14T10:00:00Z");
    await darDeBajaKiosko(retirado.id, baja);

    const activos = (await listKioskos(ahora)).filter((fila) => IPS_DE_ESTE_ARCHIVO.includes(fila.ip));
    expect(activos.map((fila) => fila.ip)).toEqual([IP(35)]);
    expect((await conteoKioskosPorSede(ahora)).get(sedeId)).toEqual({ total: 1, enLinea: 1 });

    const dadosDeBaja = (await listKioskosDadosDeBaja()).filter((fila) => IPS_DE_ESTE_ARCHIVO.includes(fila.ip));
    expect(dadosDeBaja).toEqual([{ id: retirado.id, ip: IP(36), numero: 936, dadoDeBajaEn: baja.toISOString() }]);
  });
});

describe("identificarKiosko con un kiosko dado de baja", () => {
  it("lo trae de vuelta como uno nuevo sin registrar", async () => {
    const { id } = await identificarKiosko(IP(37), new Date("2026-11-01T08:00:00Z"));
    await guardarKiosko(id, { numero: 937, sedeId });
    await darDeBajaKiosko(id, new Date("2026-11-10T08:00:00Z"));
    const vuelve = new Date("2026-11-14T09:00:00Z");

    expect(await identificarKiosko(IP(37), vuelve)).toEqual({ id, numero: null, sede: null });
    expect(await prisma.kiosko.findUniqueOrThrow({ where: { id } })).toMatchObject({
      dadoDeBajaEn: null,
      numero: null,
      sedeId: null,
      detectadoEn: vuelve,
      ultimaActividad: vuelve,
    });
    expect((await listKioskos(vuelve)).some((fila) => fila.id === id)).toBe(true);
    expect((await listKioskosDadosDeBaja()).some((fila) => fila.id === id)).toBe(false);
  });

  it("no duplica el kiosko si vuelve con dos peticiones a la vez", async () => {
    const { id } = await identificarKiosko(IP(38));
    await guardarKiosko(id, { numero: 938, sedeId });
    await darDeBajaKiosko(id);

    const [a, b] = await Promise.all([identificarKiosko(IP(38)), identificarKiosko(IP(38))]);
    expect([a, b]).toEqual([
      { id, numero: null, sede: null },
      { id, numero: null, sede: null },
    ]);
    expect(await prisma.kiosko.count({ where: { ip: IP(38) } })).toBe(1);
    expect(await prisma.kiosko.findUniqueOrThrow({ where: { id } })).toMatchObject({
      dadoDeBajaEn: null,
      numero: null,
      sedeId: null,
    });
  });

  it("no toca un kiosko activo que ya estaba registrado", async () => {
    const detectado = new Date("2026-11-01T08:00:00Z");
    const { id } = await identificarKiosko(IP(39), detectado);
    await guardarKiosko(id, { numero: 939, sedeId });
    await identificarKiosko(IP(39), new Date("2026-11-14T09:00:00Z"));

    expect(await prisma.kiosko.findUniqueOrThrow({ where: { id } })).toMatchObject({
      numero: 939,
      sedeId,
      detectadoEn: detectado,
      dadoDeBajaEn: null,
    });
  });
});
