import { describe, expect, it } from "vitest";
import {
  cumplimientoHrefDeGrupo,
  buildConsolidado, consolidadoExportRows, consolidadoHref, parseConsolidadoFilters,
  type ConsolidadoMember,
} from "./consolidado";

const HOUR = 60 * 60 * 1000;

let n = 0;
function member(over: Partial<ConsolidadoMember> = {}): ConsolidadoMember {
  n += 1;
  return {
    id: `u${n}`, activo: true, institucionId: 1, institucion: "Universidad Nacional",
    sedeId: 10, sede: "Sede Centro", workedMs: 0, percent: 0, estado: "en-curso", ...over,
  };
}

describe("buildConsolidado", () => {
  it("agrupa por institución, ordena por nombre y suma horas y estados", () => {
    const { grupos } = buildConsolidado([
      member({ institucionId: 2, institucion: "Colegio Zeta", workedMs: 2 * HOUR, percent: 10 }),
      member({ workedMs: 3 * HOUR, percent: 60 }),
      member({ workedMs: 5 * HOUR, percent: 95, estado: "por-finalizar" }),
      member({ workedMs: 1 * HOUR, percent: 100, estado: "completado" }),
    ], "institucion");
    expect(grupos.map((g) => g.nombre)).toEqual(["Colegio Zeta", "Universidad Nacional"]);
    const uni = grupos[1];
    expect(uni).toMatchObject({ activos: 3, workedMs: 9 * HOUR, enCurso: 1, porFinalizar: 1, completados: 1, enRiesgo: 0 });
    expect(uni.avancePromedio).toBe(85);
  });

  it("agrupa por sede", () => {
    const { grupos } = buildConsolidado([
      member({ sedeId: 11, sede: "Sede Norte" }), member({}), member({}),
    ], "sede");
    expect(grupos.map((g) => [g.nombre, g.activos])).toEqual([["Sede Centro", 2], ["Sede Norte", 1]]);
    expect(grupos[0].id).toBe(10);
  });

  it("el avance promedio solo cuenta a quienes tienen meta", () => {
    const { grupos } = buildConsolidado([
      member({ percent: 40 }), member({ percent: 60 }), member({ percent: null }),
    ], "institucion");
    expect(grupos[0].avancePromedio).toBe(50);
  });

  it("sin nadie con meta el avance promedio es null", () => {
    const { grupos, totales } = buildConsolidado([member({ percent: null }), member({ percent: null })], "institucion");
    expect(grupos[0].avancePromedio).toBeNull();
    expect(totales.avancePromedio).toBeNull();
  });

  it("en riesgo es estrictamente menor a 25 %", () => {
    const { grupos } = buildConsolidado([
      member({ percent: 24 }), member({ percent: 25 }), member({ percent: 0 }), member({ percent: null }),
    ], "institucion");
    expect(grupos[0].enRiesgo).toBe(2);
  });

  it("«Sin institución» va al final y no tiene id", () => {
    const { grupos } = buildConsolidado([
      member({ institucionId: null, institucion: null, percent: null }),
      member({ institucionId: 3, institucion: "Zulia" }),
    ], "institucion");
    expect(grupos.map((g) => g.nombre)).toEqual(["Zulia", "Sin institución"]);
    expect(grupos[1].id).toBeNull();
  });

  it("«Sin sede» al agrupar por sede", () => {
    const { grupos } = buildConsolidado([member({ sedeId: null, sede: null })], "sede");
    expect(grupos[0].nombre).toBe("Sin sede");
  });

  it("inactivos suman horas pero no cuentan como activos ni en ningún estado", () => {
    const { grupos } = buildConsolidado([
      member({ workedMs: 2 * HOUR, percent: 10 }),
      member({ activo: false, estado: "inactivo", workedMs: 4 * HOUR, percent: 5 }),
    ], "institucion");
    expect(grupos[0]).toMatchObject({ activos: 1, workedMs: 6 * HOUR, enCurso: 1, porFinalizar: 0, completados: 0 });
  });

  it("la fila de totales es la suma de los grupos", () => {
    const { grupos, totales } = buildConsolidado([
      member({ institucionId: 2, institucion: "B", workedMs: 2 * HOUR, percent: 10 }),
      member({ workedMs: 3 * HOUR, percent: 90, estado: "por-finalizar" }),
      member({ workedMs: 1 * HOUR, percent: 30 }),
    ], "institucion");
    expect(totales.activos).toBe(grupos.reduce((s, g) => s + g.activos, 0));
    expect(totales.workedMs).toBe(6 * HOUR);
    expect(totales.enCurso).toBe(2);
    expect(totales.porFinalizar).toBe(1);
    expect(totales.enRiesgo).toBe(1);
    expect(totales.avancePromedio).toBe(43);
  });
});

describe("consolidadoExportRows", () => {
  it("una fila por grupo más totales, con el avance como número", () => {
    const result = buildConsolidado([
      member({ workedMs: 90 * 60 * 1000, percent: 40 }), member({ percent: null }),
    ], "institucion");
    const rows = consolidadoExportRows(result, "institucion");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      "Institución": "Universidad Nacional", Activos: 2, "Horas acumuladas": 1.5, "Avance promedio (%)": 40,
      "En curso": 2, "Por finalizar": 0, Completados: 0, "En riesgo": 0,
    });
    expect(rows[1]).toMatchObject({ "Institución": "Total", Activos: 2, "Horas acumuladas": 1.5 });
  });

  it("avance sin datos va vacío y la columna se llama Sede al agrupar por sede", () => {
    const rows = consolidadoExportRows(buildConsolidado([member({ percent: null })], "sede"), "sede");
    expect(rows[0]).toMatchObject({ Sede: "Sede Centro", "Avance promedio (%)": "" });
  });
});

describe("filtros y enlaces", () => {
  it("valores por defecto: agrupa por institución y solo activos", () => {
    expect(parseConsolidadoFilters({})).toEqual({
      agrupar: "institucion", tipoInstitucion: undefined, sede: undefined, institucion: undefined, estado: "activos",
    });
  });

  it("ignora valores inválidos", () => {
    const f = parseConsolidadoFilters({ agrupar: "x", tipoInstitucion: "zzz", sede: "abc", estado: "todos" });
    expect(f).toMatchObject({ agrupar: "institucion", tipoInstitucion: undefined, sede: undefined, estado: "todos" });
  });

  it("el enlace omite los valores por defecto", () => {
    const f = parseConsolidadoFilters({});
    expect(consolidadoHref(f, {})).toBe("/admin/reportes/consolidado");
    expect(consolidadoHref(f, { agrupar: "sede", estado: "todos" })).toBe("/admin/reportes/consolidado?agrupar=sede&estado=todos");
  });
});

describe("enlace de cada grupo a Cumplimiento", () => {
  const filters = parseConsolidadoFilters({});

  it("lleva el grupo, «solo activos» y el tipo de institución para que los números coincidan", () => {
    expect(cumplimientoHrefDeGrupo(7, { ...filters, tipoInstitucion: "colegio" })).toBe(
      "/admin/reportes/cumplimiento?tipo=colegio&institucion=7&estado=activo"
    );
    expect(cumplimientoHrefDeGrupo(3, { ...filters, agrupar: "sede" })).toBe("/admin/reportes/cumplimiento?sede=3&estado=activo");
  });

  it("con inactivos incluidos no filtra por estado", () => {
    expect(cumplimientoHrefDeGrupo(7, { ...filters, estado: "todos" })).toBe("/admin/reportes/cumplimiento?institucion=7");
  });

  it("el grupo «Sin …» no tiene enlace", () => {
    expect(cumplimientoHrefDeGrupo(null, filters)).toBeNull();
  });
});
