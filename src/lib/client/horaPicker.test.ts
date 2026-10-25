import { describe, expect, it } from "vitest";
import { cambiarPeriodo, conHora12, conMinuto, formatHora, parseHoraEscrita, partesDeHora, sumarMinutos } from "./horaPicker";

describe("partesDeHora", () => {
  it("separa la hora en 12 h, minuto y periodo", () => {
    expect(partesDeHora("08:07")).toEqual({ hora12: 8, minuto: 7, periodo: "am" });
    expect(partesDeHora("20:30")).toEqual({ hora12: 8, minuto: 30, periodo: "pm" });
    expect(partesDeHora("00:15")).toEqual({ hora12: 12, minuto: 15, periodo: "am" });
    expect(partesDeHora("12:00")).toEqual({ hora12: 12, minuto: 0, periodo: "pm" });
  });

  it("devuelve null si no es una hora válida", () => {
    expect(partesDeHora("")).toBeNull();
    expect(partesDeHora("24:00")).toBeNull();
    expect(partesDeHora("8:07")).toBeNull();
  });
});

describe("sumarMinutos", () => {
  it("avanza de 1 en 1 y el minuto 59 sube la hora", () => {
    expect(sumarMinutos("08:07", 1)).toBe("08:08");
    expect(sumarMinutos("08:59", 1)).toBe("09:00");
    expect(sumarMinutos("09:00", -1)).toBe("08:59");
  });

  it("da la vuelta al día en vez de salirse", () => {
    expect(sumarMinutos("23:59", 1)).toBe("00:00");
    expect(sumarMinutos("00:00", -1)).toBe("23:59");
    expect(sumarMinutos("23:10", 60)).toBe("00:10");
  });
});

describe("conHora12 / conMinuto / cambiarPeriodo", () => {
  it("escribe la hora respetando el periodo", () => {
    expect(conHora12("08:07", 3)).toBe("03:07");
    expect(conHora12("20:07", 3)).toBe("15:07");
    expect(conHora12("08:07", 12)).toBe("00:07");
    expect(conHora12("20:07", 12)).toBe("12:07");
  });

  it("escribe el minuto sin tocar la hora", () => {
    expect(conMinuto("08:07", 45)).toBe("08:45");
  });

  it("pasa de a. m. a p. m. y al revés", () => {
    expect(cambiarPeriodo("08:07", "pm")).toBe("20:07");
    expect(cambiarPeriodo("20:07", "am")).toBe("08:07");
    expect(cambiarPeriodo("08:07", "am")).toBe("08:07");
  });
});

describe("parseHoraEscrita", () => {
  it("entiende lo que escribe la coordinadora", () => {
    expect(parseHoraEscrita("8:07")).toBe("08:07");
    expect(parseHoraEscrita("08:07")).toBe("08:07");
    expect(parseHoraEscrita("20:07")).toBe("20:07");
    expect(parseHoraEscrita("8")).toBe("08:00");
    expect(parseHoraEscrita("807")).toBe("08:07");
    expect(parseHoraEscrita("1730")).toBe("17:30");
    expect(parseHoraEscrita(" 8.07 ")).toBe("08:07");
  });

  it("respeta a. m. / p. m. en sus formas habituales", () => {
    expect(parseHoraEscrita("8:07 pm")).toBe("20:07");
    expect(parseHoraEscrita("8:07 p. m.")).toBe("20:07");
    expect(parseHoraEscrita("8:07PM")).toBe("20:07");
    expect(parseHoraEscrita("12:30 a. m.")).toBe("00:30");
    expect(parseHoraEscrita("12:30 pm")).toBe("12:30");
  });

  it("rechaza lo que no es una hora", () => {
    expect(parseHoraEscrita("")).toBeNull();
    expect(parseHoraEscrita("25:00")).toBeNull();
    expect(parseHoraEscrita("8:75")).toBeNull();
    expect(parseHoraEscrita("13:00 pm")).toBeNull();
    expect(parseHoraEscrita("hola")).toBeNull();
  });
});

describe("formatHora", () => {
  it("muestra la hora en 12 h como el resto de la app", () => {
    expect(formatHora("08:07")).toBe("8:07 a. m.");
    expect(formatHora("00:05")).toBe("12:05 a. m.");
    expect(formatHora("17:30")).toBe("5:30 p. m.");
    expect(formatHora("")).toBe("");
  });
});
