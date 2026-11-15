import { describe, expect, it } from "vitest";
import { textoUltimaActividad } from "./kioskoTiempo";

// Bogotá es UTC-5 todo el año: 13:14Z son las 08:14 de allá.
const AHORA = new Date("2026-11-14T13:14:00Z");
const antes = (ms: number) => new Date(AHORA.getTime() - ms);
const MIN = 60_000;

describe("textoUltimaActividad", () => {
  it("menos de un minuto: «hace un momento»", () => {
    expect(textoUltimaActividad(antes(30_000), AHORA)).toBe("hace un momento");
  });

  it("un reloj adelantado no da tiempos negativos", () => {
    expect(textoUltimaActividad(antes(-5 * MIN), AHORA)).toBe("hace un momento");
  });

  it("minutos dentro de la última hora", () => {
    expect(textoUltimaActividad(antes(MIN), AHORA)).toBe("hace 1 min");
    expect(textoUltimaActividad(antes(2 * MIN + 59_000), AHORA)).toBe("hace 2 min");
    expect(textoUltimaActividad(antes(59 * MIN), AHORA)).toBe("hace 59 min");
  });

  it("más de una hora, el mismo día en Bogotá: «hoy HH:mm»", () => {
    // 07:00 de Bogotá.
    expect(textoUltimaActividad(new Date("2026-11-14T12:00:00Z"), AHORA)).toBe("hoy 07:00");
    // 00:05 de Bogotá, aunque en UTC sea otro día.
    expect(textoUltimaActividad(new Date("2026-11-14T05:05:00Z"), AHORA)).toBe("hoy 00:05");
  });

  it("el día anterior en Bogotá: «ayer HH:mm»", () => {
    // 23:50 del 13 en Bogotá (04:50Z del 14).
    expect(textoUltimaActividad(new Date("2026-11-14T04:50:00Z"), AHORA)).toBe("ayer 23:50");
    expect(textoUltimaActividad(new Date("2026-11-13T22:30:00Z"), AHORA)).toBe("ayer 17:30");
  });

  it("antes de ayer: la fecha", () => {
    expect(textoUltimaActividad(new Date("2026-11-02T13:14:00Z"), AHORA)).toBe("2 de nov de 2026");
  });
});
