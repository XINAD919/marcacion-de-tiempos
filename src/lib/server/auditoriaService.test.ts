import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseAuditoriaFilters } from "@/lib/reportes/auditoria";
import { getAuditoria } from "./auditoriaService";
import { anular, corregirHora, reasignar, registrarSalida, restaurar } from "./correccionService";
import { prisma } from "./prisma";

// Prefijo propio para no chocar con datos reales del entorno de desarrollo.
const PREFIX = "990093";
let adminId: string;
let userId: string;
let otroId: string;

function ayer(h: number, m = 0) {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(h, m, 0, 0);
  return d;
}

async function cleanup() {
  const users = await prisma.user.findMany({ where: { cedula: { startsWith: PREFIX } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.attendanceLog.updateMany({ where: { userId: { in: ids } }, data: { reemplazaAId: null } });
  await prisma.attendanceLog.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.admin.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

beforeAll(async () => {
  await cleanup();
  adminId = (await prisma.admin.create({ data: { email: `${PREFIX}@test.local`, nombre: "Admin Auditoria", passwordHash: "x" } })).id;
  const base = { tipo: "natural", horaInicio: "08:00", horaFin: "12:00" };
  userId = (await prisma.user.create({ data: { cedula: `${PREFIX}001`, nombre: "Auditada Uno", ...base } })).id;
  otroId = (await prisma.user.create({ data: { cedula: `${PREFIX}002`, nombre: "Auditada Dos", ...base } })).id;
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("getAuditoria", () => {
  it("lista las correcciones hechas con el servicio real, una por acción", async () => {
    const motivo = "Prueba de auditoría";
    const base = { adminId, motivo };
    const mk = (tipo: string, marcadoEn: Date, uid = userId) =>
      prisma.attendanceLog.create({ data: { userId: uid, tipo, metodo: "face", deviceId: "t", marcadoEn } });

    const entrada = await mk("IN", ayer(8));
    expect(await registrarSalida({ ...base, entradaId: entrada.id, hora: ayer(12) })).toEqual({ ok: true });
    const entrada2 = await mk("IN", ayer(14));
    expect(await corregirHora({ ...base, marcaId: entrada2.id, hora: ayer(15) })).toEqual({ ok: true });
    const corregida = await prisma.attendanceLog.findFirstOrThrow({ where: { reemplazaAId: entrada2.id } });
    expect(await registrarSalida({ ...base, entradaId: corregida.id, hora: ayer(15, 30) })).toEqual({ ok: true });
    const entrada3 = await mk("IN", ayer(16, 30), otroId);
    expect(await anular({ ...base, marcaId: entrada3.id, incluirPareja: false })).toEqual({ ok: true });
    expect(await restaurar({ ...base, marcaId: entrada3.id })).toEqual({ ok: true });
    const copia = await prisma.attendanceLog.findFirstOrThrow({ where: { reemplazaAId: entrada3.id } });
    expect(await reasignar({ ...base, marcaId: copia.id, destinoUserId: userId })).toEqual({ ok: true });

    const { events, resumen } = await getAuditoria(parseAuditoriaFilters({ periodo: "todo", q: PREFIX }));
    expect(events.map((e) => e.accion).sort()).toEqual(
      ["anular", "corregir", "reasignar", "registrar-salida", "registrar-salida", "restaurar"]
    );
    expect(events.every((e) => !e.deducida && e.fecha && e.admin === "Admin Auditoria" && e.motivo === motivo)).toBe(true);
    expect(resumen.porAdmin).toEqual([{ id: adminId, nombre: "Admin Auditoria", total: 6 }]);
  });
});
