import { describe, expect, it } from "vitest";
import { formatHorasPrevias, parseHorasPrevias } from "./horasPrevias";

describe("parseHorasPrevias", () => {
  it("acepta horas enteras, con decimales (coma o punto) y h:mm", () => {
    expect(parseHorasPrevias("126")).toEqual({ ok: true, minutos: 126 * 60 });
    expect(parseHorasPrevias("126,5")).toEqual({ ok: true, minutos: 126 * 60 + 30 });
    expect(parseHorasPrevias(" 126.25 ")).toEqual({ ok: true, minutos: 126 * 60 + 15 });
    expect(parseHorasPrevias("126:30")).toEqual({ ok: true, minutos: 126 * 60 + 30 });
    expect(parseHorasPrevias("0:45")).toEqual({ ok: true, minutos: 45 });
  });

  it("explica por qué no sirve lo escrito", () => {
    expect(parseHorasPrevias("")).toEqual({ ok: false, error: "Escribe cuántas horas tenía" });
    expect(parseHorasPrevias("muchas")).toEqual({ ok: false, error: "Escribe las horas como 126, 126,5 o 126:30" });
    expect(parseHorasPrevias("126:75")).toEqual({ ok: false, error: "Escribe las horas como 126, 126,5 o 126:30" });
    expect(parseHorasPrevias("0")).toEqual({ ok: false, error: "Las horas deben estar entre 0:01 y 5000" });
    expect(parseHorasPrevias("5000,5")).toEqual({ ok: false, error: "Las horas deben estar entre 0:01 y 5000" });
  });
});

describe("formatHorasPrevias", () => {
  it("vuelve a escribir lo guardado de forma que se lee igual", () => {
    expect(formatHorasPrevias(126 * 60)).toBe("126");
    expect(formatHorasPrevias(126 * 60 + 30)).toBe("126:30");
    expect(formatHorasPrevias(5)).toBe("0:05");
    expect(formatHorasPrevias(0)).toBe("");
  });

  it("lo que escribe se vuelve a leer como los mismos minutos", () => {
    for (const minutos of [1, 59, 60, 7590, 300000]) {
      expect(parseHorasPrevias(formatHorasPrevias(minutos))).toEqual({ ok: true, minutos });
    }
  });
});
