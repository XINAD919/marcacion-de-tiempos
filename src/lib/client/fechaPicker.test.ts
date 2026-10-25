import { describe, expect, it } from "vitest";
import { formatFecha, formatRango, parseFechaEscrita, presetsRango } from "./fechaPicker";

describe("parseFechaEscrita", () => {
  it("entiende día/mes/año como se escribe en Colombia", () => {
    expect(parseFechaEscrita("5/10/2026")).toBe("2026-10-05");
    expect(parseFechaEscrita("05/10/2026")).toBe("2026-10-05");
    expect(parseFechaEscrita("5-10-2026")).toBe("2026-10-05");
    expect(parseFechaEscrita(" 5.10.2026 ")).toBe("2026-10-05");
    expect(parseFechaEscrita("2026-10-05")).toBe("2026-10-05");
  });

  it("rechaza fechas que no existen o no son fechas", () => {
    expect(parseFechaEscrita("")).toBeNull();
    expect(parseFechaEscrita("31/2/2026")).toBeNull();
    expect(parseFechaEscrita("10/05")).toBeNull();
    expect(parseFechaEscrita("hola")).toBeNull();
  });
});

describe("formatFecha", () => {
  it("muestra día de la semana, día, mes y año", () => {
    expect(formatFecha("2026-10-05")).toBe("Lun 5 oct 2026");
    expect(formatFecha("2026-10-25")).toBe("Dom 25 oct 2026");
    expect(formatFecha("")).toBe("");
  });
});

describe("formatRango", () => {
  it("no repite el mes ni el año cuando coinciden", () => {
    expect(formatRango("2026-10-01", "2026-10-15")).toBe("1 – 15 oct 2026");
    expect(formatRango("2026-09-28", "2026-10-03")).toBe("28 sep – 3 oct 2026");
    expect(formatRango("2025-12-28", "2026-01-03")).toBe("28 dic 2025 – 3 ene 2026");
  });

  it("un solo día se muestra una vez", () => {
    expect(formatRango("2026-10-05", "2026-10-05")).toBe("5 oct 2026");
  });

  it("sin rango completo muestra lo que hay", () => {
    expect(formatRango("2026-10-05", "")).toBe("Desde 5 oct 2026");
    expect(formatRango("", "")).toBe("");
  });
});

describe("presetsRango", () => {
  const hoy = new Date(2026, 9, 24, 15, 30);

  it("calcula los atajos a partir de hoy", () => {
    const presets = Object.fromEntries(presetsRango(hoy).map((p) => [p.label, [p.desde, p.hasta]]));
    expect(presets).toEqual({
      Hoy: ["2026-10-24", "2026-10-24"],
      "Últimos 7 días": ["2026-10-18", "2026-10-24"],
      "Este mes": ["2026-10-01", "2026-10-24"],
      "Mes pasado": ["2026-09-01", "2026-09-30"],
    });
  });

  it("agrega «Desde su inicio» solo si hay fecha de inicio", () => {
    const presets = presetsRango(hoy, "2026-08-01");
    expect(presets.at(-1)).toEqual({ label: "Desde su inicio", desde: "2026-08-01", hasta: "2026-10-24" });
  });

  it("el mes pasado de enero es diciembre del año anterior", () => {
    const enero = presetsRango(new Date(2026, 0, 10)).find((p) => p.label === "Mes pasado");
    expect(enero).toEqual({ label: "Mes pasado", desde: "2025-12-01", hasta: "2025-12-31" });
  });
});
