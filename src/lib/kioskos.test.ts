import { describe, expect, it } from "vitest";
import { EN_LINEA_MS, estaEnLinea, nombreKiosko, parseKioskoForm, ubicacionKiosko } from "./kioskos";

describe("estaEnLinea", () => {
  const ahora = new Date("2026-11-14T10:00:00Z");

  it("está en línea si avisó hace menos de 3 minutos", () => {
    expect(estaEnLinea(new Date(ahora.getTime() - 60_000), ahora)).toBe(true);
    expect(estaEnLinea(new Date(ahora.getTime() - EN_LINEA_MS + 1), ahora)).toBe(true);
  });

  it("está sin conexión desde los 3 minutos", () => {
    expect(EN_LINEA_MS).toBe(3 * 60_000);
    expect(estaEnLinea(new Date(ahora.getTime() - EN_LINEA_MS), ahora)).toBe(false);
  });
});

describe("nombreKiosko", () => {
  it("nombra el kiosko por su número, o «Sin registrar»", () => {
    expect(nombreKiosko(2)).toBe("Kiosko 2");
    expect(nombreKiosko(null)).toBe("Sin registrar");
  });
});

describe("ubicacionKiosko", () => {
  it("dice sede y punto como la maqueta 1c, o solo el punto si no tiene sede", () => {
    expect(ubicacionKiosko({ numero: 2, sede: "Sede Centro" })).toBe("Sede Centro · Punto 2");
    expect(ubicacionKiosko({ numero: 2, sede: null })).toBe("Punto 2");
  });

  it("no dice nada de un kiosko sin registrar", () => {
    expect(ubicacionKiosko({ numero: null, sede: "Sede Centro" })).toBeNull();
    expect(ubicacionKiosko(null)).toBeNull();
  });
});

describe("parseKioskoForm", () => {
  it("acepta número y sede", () => {
    expect(parseKioskoForm({ numero: " 2 ", sedeId: "7" })).toEqual({ ok: true, value: { numero: 2, sedeId: 7 } });
  });

  it("la sede es opcional", () => {
    expect(parseKioskoForm({ numero: "3", sedeId: "" })).toEqual({ ok: true, value: { numero: 3, sedeId: null } });
    expect(parseKioskoForm({ numero: "3" })).toEqual({ ok: true, value: { numero: 3, sedeId: null } });
  });

  it("exige un número entero entre 1 y 999", () => {
    for (const numero of ["", "0", "1000", "2.5", "-1", "dos", undefined]) {
      expect(parseKioskoForm({ numero, sedeId: "" })).toEqual({
        ok: false,
        errors: { numero: "Escribe un número entero entre 1 y 999." },
      });
    }
  });

  it("rechaza una sede que no es de la lista", () => {
    expect(parseKioskoForm({ numero: "1", sedeId: "abc" })).toEqual({
      ok: false,
      errors: { sedeId: "Elige una sede de la lista." },
    });
  });
});
