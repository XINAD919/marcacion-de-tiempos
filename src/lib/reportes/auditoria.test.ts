import { describe, expect, it } from "vitest";
import {
  type AuditOriginal, type AuditRow, buildAuditEvents, describirCambio, filterAuditEvents,
  parseAuditoriaFilters, summarizeAudit,
} from "./auditoria";

const at = (hhmm: string, day = "2026-09-14") => new Date(`${day}T${hhmm}:00`);

function fila(over: Partial<AuditRow> & { id: string }): AuditRow {
  return {
    userId: "u1", userNombre: "Ana", userCedula: "100", tipo: "IN", marcadoEn: at("08:00"), metodo: "face",
    accion: null, registradaEn: null, motivo: null, registradoPorId: null, registradoPorNombre: null,
    anuladaEn: null, anuladaPorId: null, anuladaPorNombre: null, motivoAnulacion: null,
    reemplazaAId: null, reemplazaA: null, ...over,
  };
}

const manual = (over: Partial<AuditRow> & { id: string }) =>
  fila({ metodo: "manual", registradoPorId: "a1", registradoPorNombre: "Coord", motivo: "Se olvidó", ...over });

const original = (over: Partial<AuditOriginal> = {}): AuditOriginal => ({
  userId: "u1", userNombre: "Ana", tipo: "IN", marcadoEn: at("08:00"), anuladaEn: at("10:00", "2026-09-15"), ...over,
});

describe("buildAuditEvents", () => {
  it("usa la acción guardada y la fecha de registro", () => {
    const [e] = buildAuditEvents([manual({ id: "m1", accion: "registrar-salida", tipo: "OUT", registradaEn: at("18:00", "2026-09-15") })]);
    expect(e).toMatchObject({ accion: "registrar-salida", deducida: false, admin: "Coord", motivo: "Se olvidó", anterior: null });
    expect(e!.fecha).toEqual(at("18:00", "2026-09-15"));
    expect(e!.nuevo).toMatchObject({ tipo: "OUT" });
  });

  it("deduce registrar entrada o salida de una manual vieja sin original", () => {
    const events = buildAuditEvents([manual({ id: "a", tipo: "IN" }), manual({ id: "b", tipo: "OUT" })]);
    expect(events.map((e) => [e.id, e.accion, e.deducida, e.fecha]).sort()).toEqual([
      ["a", "registrar-entrada", true, null], ["b", "registrar-salida", true, null],
    ]);
  });

  it("deduce reasignar cuando cambia la persona, con la fecha de la anulación original", () => {
    const [e] = buildAuditEvents([manual({ id: "m", userId: "u2", userNombre: "Luis", reemplazaAId: "o", reemplazaA: original() })]);
    expect(e).toMatchObject({ accion: "reasignar", deducida: true });
    expect(e!.fecha).toEqual(at("10:00", "2026-09-15"));
    expect(describirCambio(e!)).toEqual({ antes: "Entrada 08:00 de Ana", despues: "Entrada 08:00 de Luis" });
  });

  it("deduce corregir cuando cambia la hora", () => {
    const [e] = buildAuditEvents([manual({ id: "m", marcadoEn: at("09:00"), reemplazaAId: "o", reemplazaA: original() })]);
    expect(e).toMatchObject({ accion: "corregir", deducida: true });
    expect(describirCambio(e!)).toEqual({ antes: "Entrada 08:00", despues: "Entrada 09:00" });
  });

  it("deduce restaurar cuando persona y hora no cambian, con fecha desconocida", () => {
    const [e] = buildAuditEvents([manual({ id: "m", reemplazaAId: "o", reemplazaA: original() })]);
    expect(e).toMatchObject({ accion: "restaurar", deducida: true, fecha: null });
  });

  it("una anulación suelta es un evento «anular» con valor anterior y sin nuevo", () => {
    const [e] = buildAuditEvents([fila({ id: "x", anuladaEn: at("11:00", "2026-09-15"), anuladaPorId: "a2", anuladaPorNombre: "Otra", motivoAnulacion: "Duplicada" })]);
    expect(e).toMatchObject({ accion: "anular", admin: "Otra", motivo: "Duplicada", nuevo: null, deducida: false });
    expect(describirCambio(e!)).toEqual({ antes: "Entrada 08:00", despues: "—" });
  });

  it("la anulación que forma parte de corregir o reasignar no es un evento aparte", () => {
    const o = fila({ id: "o", anuladaEn: at("10:00", "2026-09-15"), anuladaPorId: "a1", anuladaPorNombre: "Coord" });
    const copia = manual({ id: "c", accion: "corregir", registradaEn: at("10:00", "2026-09-15"), marcadoEn: at("09:00"), reemplazaAId: "o", reemplazaA: original() });
    expect(buildAuditEvents([o, copia]).map((e) => e.accion)).toEqual(["corregir"]);
    const o2 = fila({ id: "o2", anuladaEn: at("10:00", "2026-09-15") });
    const deducida = manual({ id: "c2", userId: "u2", reemplazaAId: "o2", reemplazaA: original() });
    expect(buildAuditEvents([o2, deducida]).map((e) => e.accion)).toEqual(["reasignar"]);
  });

  it("anular y luego restaurar dan dos eventos", () => {
    const o = fila({ id: "o", anuladaEn: at("10:00", "2026-09-15"), anuladaPorId: "a1", anuladaPorNombre: "Coord" });
    const copia = manual({ id: "r", accion: "restaurar", registradaEn: at("12:00", "2026-09-15"), reemplazaAId: "o", reemplazaA: original() });
    expect(buildAuditEvents([o, copia]).map((e) => e.accion)).toEqual(["restaurar", "anular"]);
  });

  it("ordena por fecha descendente y deja al final las de fecha desconocida, por la hora marcada", () => {
    const events = buildAuditEvents([
      manual({ id: "viejaA", tipo: "OUT", marcadoEn: at("17:00", "2026-09-01") }),
      manual({ id: "nueva", accion: "registrar-entrada", registradaEn: at("09:00", "2026-09-16") }),
      manual({ id: "viejaB", tipo: "OUT", marcadoEn: at("17:00", "2026-09-10") }),
      manual({ id: "media", accion: "registrar-entrada", registradaEn: at("09:00", "2026-09-15") }),
    ]);
    expect(events.map((e) => e.id)).toEqual(["nueva", "media", "viejaB", "viejaA"]);
  });
});

describe("filterAuditEvents y resúmenes", () => {
  const now = at("12:00", "2026-09-20");
  const events = buildAuditEvents([
    manual({ id: "reciente", accion: "registrar-entrada", registradaEn: at("09:00", "2026-09-19") }),
    manual({ id: "hace20", accion: "registrar-salida", tipo: "OUT", registradaEn: at("09:00", "2026-08-31"), registradoPorId: "a2", registradoPorNombre: "Otra", userId: "u2", userNombre: "Luis", userCedula: "200" }),
    manual({ id: "vieja", accion: "registrar-entrada", registradaEn: at("09:00", "2025-01-01") }),
    manual({ id: "sinFecha", tipo: "IN" }),
  ]);
  const f = (p: Record<string, string>) => parseAuditoriaFilters(p);

  it("por defecto son los últimos 30 días y excluye lo de fecha desconocida", () => {
    expect(filterAuditEvents(events, f({}), now).map((e) => e.id)).toEqual(["reciente", "hace20"]);
    expect(filterAuditEvents(events, f({ periodo: "7d" }), now).map((e) => e.id)).toEqual(["reciente"]);
  });

  it("«Todo» incluye lo de fecha desconocida", () => {
    expect(filterAuditEvents(events, f({ periodo: "todo" }), now)).toHaveLength(4);
  });

  it("filtra por administrador, acción y persona (nombre o cédula)", () => {
    expect(filterAuditEvents(events, f({ periodo: "todo", admin: "a2" }), now).map((e) => e.id)).toEqual(["hace20"]);
    expect(filterAuditEvents(events, f({ periodo: "todo", accion: "registrar-salida" }), now).map((e) => e.id)).toEqual(["hace20"]);
    expect(filterAuditEvents(events, f({ periodo: "todo", q: "LUIS" }), now).map((e) => e.id)).toEqual(["hace20"]);
    expect(filterAuditEvents(events, f({ periodo: "todo", q: "200" }), now).map((e) => e.id)).toEqual(["hace20"]);
  });

  it("resume por administrador y las personas con más correcciones", () => {
    const todo = filterAuditEvents(events, f({ periodo: "todo" }), now);
    const r = summarizeAudit(todo);
    expect(r.porAdmin.map((c) => [c.nombre, c.total])).toEqual([["Coord", 3], ["Otra", 1]]);
    expect(r.porPersona.map((c) => [c.nombre, c.total])).toEqual([["Ana", 3], ["Luis", 1]]);
  });
});
