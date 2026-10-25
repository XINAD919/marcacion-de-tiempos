import { describe, expect, it } from "vitest";
import { buildDiasConstancia, constanciaExportHref, constanciasLoteHref, constanciaExportRows, parseConstanciaFilters, resolvePeriodo, type MarcaConstancia } from "./constancia";

const HOUR = 60 * 60 * 1000;
const at = (hhmm: string, day = "2026-09-14") => new Date(`${day}T${hhmm}:00`);
const day = (iso: string) => new Date(`${iso}T00:00:00`);
const hoy = at("10:00", "2026-10-01");
const marca = (tipo: "IN" | "OUT", hhmm: string, d = "2026-09-14", metodo = "face"): MarcaConstancia => ({
  tipo, metodo, marcadoEn: at(hhmm, d),
});

describe("resolvePeriodo", () => {
  it("por defecto va de la fecha de inicio a hoy", () => {
    const p = resolvePeriodo({}, { fechaInicio: day("2026-08-03"), primeraMarca: at("08:00"), hoy });
    expect(p.desde).toEqual(day("2026-08-03"));
    expect(p.hasta).toEqual(day("2026-10-01"));
  });

  it("sin fecha de inicio usa la primera marcación", () => {
    const p = resolvePeriodo({}, { fechaInicio: null, primeraMarca: at("08:00"), hoy });
    expect(p.desde).toEqual(day("2026-09-14"));
  });

  it("sin fecha de inicio ni marcaciones empieza hoy", () => {
    const p = resolvePeriodo({}, { fechaInicio: null, primeraMarca: null, hoy });
    expect(p.desde).toEqual(day("2026-10-01"));
  });

  it("respeta fechas válidas", () => {
    const p = resolvePeriodo({ desde: "2026-09-01", hasta: "2026-09-30" }, { fechaInicio: day("2026-08-03"), primeraMarca: null, hoy });
    expect(p.desde).toEqual(day("2026-09-01"));
    expect(p.hasta).toEqual(day("2026-09-30"));
  });

  it("una fecha inválida vuelve a su valor por defecto", () => {
    const p = resolvePeriodo({ desde: "2026-02-30", hasta: "hola" }, { fechaInicio: day("2026-08-03"), primeraMarca: null, hoy });
    expect(p.desde).toEqual(day("2026-08-03"));
    expect(p.hasta).toEqual(day("2026-10-01"));
  });

  it("un rango invertido vuelve a los valores por defecto", () => {
    const p = resolvePeriodo({ desde: "2026-09-30", hasta: "2026-09-01" }, { fechaInicio: day("2026-08-03"), primeraMarca: null, hoy });
    expect(p.desde).toEqual(day("2026-08-03"));
    expect(p.hasta).toEqual(day("2026-10-01"));
  });
});

describe("buildDiasConstancia", () => {
  const periodo = { desde: day("2026-09-01"), hasta: day("2026-09-30") };

  it("lista dos tramos de un mismo día y suma su jornada", () => {
    const { dias, workedMs } = buildDiasConstancia(
      [marca("IN", "08:00"), marca("OUT", "12:00"), marca("IN", "13:00"), marca("OUT", "15:00")],
      periodo, {}
    );
    expect(dias).toHaveLength(1);
    expect(dias[0]!.fecha).toBe("2026-09-14");
    expect(dias[0]!.tramos.map((t) => t.texto)).toEqual(["08:00 – 12:00", "13:00 – 15:00"]);
    expect(dias[0]!.jornadaMs).toBe(6 * HOUR);
    expect(workedMs).toBe(6 * HOUR);
  });

  it("dos tramos con el mismo texto tienen claves distintas (sirven de key en React)", () => {
    const { dias } = buildDiasConstancia(
      [marca("IN", "21:50"), marca("OUT", "21:50"), marca("IN", "21:50"), marca("OUT", "21:50")].map((m, i) => ({
        ...m, marcadoEn: new Date(m.marcadoEn.getTime() + i * 1000),
      })),
      periodo, {}
    );
    const [a, b] = dias[0]!.tramos;
    expect(a!.texto).toBe(b!.texto);
    expect(a!.clave).not.toBe(b!.clave);
  });

  it("una entrada sin salida dice «sin salida» y no suma", () => {
    const { dias, workedMs } = buildDiasConstancia([marca("IN", "08:00")], periodo, {});
    expect(dias[0]!.tramos.map((t) => t.texto)).toEqual(["08:00 – sin salida"]);
    expect(dias[0]!.jornadaMs).toBe(0);
    expect(workedMs).toBe(0);
  });

  it("señala los días con alguna marcación manual", () => {
    const { dias } = buildDiasConstancia(
      [marca("IN", "08:00"), marca("OUT", "12:00", "2026-09-14", "manual"), marca("IN", "08:00", "2026-09-15"), marca("OUT", "09:00", "2026-09-15")],
      periodo, {}
    );
    expect(dias.map((d) => d.manual)).toEqual([true, false]);
  });

  it("aplica la jornada máxima por día", () => {
    const { dias, workedMs } = buildDiasConstancia([marca("IN", "06:00"), marca("OUT", "20:00")], periodo, { maxDailyMs: 9 * HOUR });
    expect(dias[0]!.jornadaMs).toBe(9 * HOUR);
    expect(workedMs).toBe(9 * HOUR);
  });

  it("solo incluye los días dentro del período, extremos incluidos", () => {
    const { dias, workedMs } = buildDiasConstancia(
      [marca("IN", "08:00", "2026-08-31"), marca("OUT", "10:00", "2026-08-31"),
       marca("IN", "08:00", "2026-09-01"), marca("OUT", "10:00", "2026-09-01"),
       marca("IN", "08:00", "2026-09-30"), marca("OUT", "10:00", "2026-09-30"),
       marca("IN", "08:00", "2026-10-01"), marca("OUT", "10:00", "2026-10-01")],
      periodo, {}
    );
    expect(dias.map((d) => d.fecha)).toEqual(["2026-09-01", "2026-09-30"]);
    expect(workedMs).toBe(4 * HOUR);
  });
});

describe("constanciaExportRows", () => {
  it("una fila por día con tramos, horas y marca de coordinación", () => {
    const { dias } = buildDiasConstancia(
      [marca("IN", "08:00"), marca("OUT", "12:30", "2026-09-14", "manual")],
      { desde: day("2026-09-01"), hasta: day("2026-09-30") }, {}
    );
    expect(constanciaExportRows(dias)).toEqual([
      { Fecha: "2026-09-14", Tramos: "08:00 – 12:30", "Jornada (h)": 4.5, "Registrada por coordinación": "Sí" },
    ]);
  });
});

describe("enlaces", () => {
  it("la exportación lleva el período resuelto", () => {
    expect(constanciaExportHref("u1", { desde: day("2026-09-01"), hasta: day("2026-09-30") }))
      .toBe("/api/reportes/constancias/u1/export?desde=2026-09-01&hasta=2026-09-30");
  });

  it("los filtros de la lista ignoran la página inválida", () => {
    expect(parseConstanciaFilters({ page: "-3", q: " ana " }).page).toBe(1);
    expect(parseConstanciaFilters({ q: " ana " }).q).toBe("ana");
  });
});

describe("constanciasLoteHref", () => {
  it("lleva q, tipo, institución y sede, y descarta la página", () => {
    const filters = parseConstanciaFilters({ q: "ana", tipo: "colegio", institucion: "3", sede: "2", page: "4" });
    const params = new URLSearchParams(constanciasLoteHref(filters).split("?")[1]);
    expect(constanciasLoteHref(filters).startsWith("/admin/reportes/constancias/lote?")).toBe(true);
    expect(Object.fromEntries(params)).toEqual({ q: "ana", tipo: "colegio", institucion: "3", sede: "2" });
  });

  it("sin filtros es la ruta sola", () => {
    expect(constanciasLoteHref(parseConstanciaFilters({}))).toBe("/admin/reportes/constancias/lote");
  });
});
