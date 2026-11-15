import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/server/prisma";
import { POST } from "./route";

// TEST-NET-2: rango reservado para documentación, nunca es un kiosko real.
const KIOSKO_IP = "198.51.100.42";
const SEDE = "Sede de Prueba Aviso Kiosko";

function aviso(ip?: string): Request {
  return new Request("http://localhost/api/marcacion/kiosko", {
    method: "POST",
    headers: ip ? { "x-forwarded-for": ip } : {},
  });
}

async function cleanup() {
  await prisma.kiosko.deleteMany({ where: { ip: KIOSKO_IP } });
}

beforeEach(cleanup);

afterAll(async () => {
  await cleanup();
  await prisma.sede.deleteMany({ where: { nombre: SEDE } });
});

describe("POST /api/marcacion/kiosko", () => {
  it("detecta un kiosko nuevo y le dice que está sin registrar", async () => {
    const response = await POST(aviso(KIOSKO_IP));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ numero: null, sede: null });
    expect(await prisma.kiosko.count({ where: { ip: KIOSKO_IP } })).toBe(1);
  });

  it("devuelve número y sede de un kiosko registrado y anota su actividad", async () => {
    const sede = await prisma.sede.upsert({ where: { nombre: SEDE }, create: { nombre: SEDE }, update: {} });
    const antes = new Date("2026-01-01T00:00:00Z");
    await prisma.kiosko.create({
      data: { ip: KIOSKO_IP, numero: 2, sedeId: sede.id, detectadoEn: antes, ultimaActividad: antes },
    });

    expect(await (await POST(aviso(KIOSKO_IP))).json()).toEqual({ numero: 2, sede: SEDE });
    const fila = await prisma.kiosko.findUniqueOrThrow({ where: { ip: KIOSKO_IP } });
    expect(fila.ultimaActividad.getTime()).toBeGreaterThan(antes.getTime());
  });

  it("sin IP no crea nada y responde sin identidad", async () => {
    const antes = await prisma.kiosko.count();
    expect(await (await POST(aviso())).json()).toEqual({ numero: null, sede: null });
    expect(await prisma.kiosko.count()).toBe(antes);
  });
});
