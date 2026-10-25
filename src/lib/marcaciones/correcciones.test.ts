import { describe, expect, it } from "vitest";
import { horaEnDia, horaSugerida, MENSAJE, parseMotivo, rangoSalida } from "./correcciones";

const dia = new Date("2026-10-17T00:00:00");

describe("parseMotivo", () => {
  it("rechaza motivos cortos tras recortar", () => {
    expect(parseMotivo("  ab ")).toEqual({ ok: false, error: MENSAJE.motivoCorto });
    expect(parseMotivo(null)).toEqual({ ok: false, error: MENSAJE.motivoCorto });
  });
  it("rechaza más de 300 caracteres", () => {
    expect(parseMotivo("a".repeat(301))).toEqual({ ok: false, error: MENSAJE.motivoLargo });
    expect(parseMotivo("a".repeat(300)).ok).toBe(true);
  });
  it("recorta espacios", () => {
    expect(parseMotivo(" Cita médica ")).toEqual({ ok: true, value: "Cita médica" });
  });
});

describe("horaEnDia", () => {
  it("devuelve la hora en el día local dado", () => {
    expect(horaEnDia(dia, "13:05")).toEqual(new Date("2026-10-17T13:05:00"));
  });
  it("devuelve null con formatos inválidos", () => {
    for (const v of ["", "25:00", "7", null, undefined, 1305, "13:60"]) expect(horaEnDia(dia, v)).toBeNull();
  });
});

describe("horaSugerida", () => {
  it("prefiere la hora fin del practicante, luego el cierre de la sede", () => {
    expect(horaSugerida(dia, "13:00", "17:00")).toBe("13:00");
    expect(horaSugerida(dia, null, "17:00")).toBe("17:00");
    expect(horaSugerida(dia, null, null)).toBeNull();
  });
});

describe("rangoSalida", () => {
  const en = (hhmmss: string, day = "2026-10-20") => new Date(`${day}T${hhmmss}`);
  const despues = en("12:00:00", "2026-10-24");

  it("va del minuto siguiente a la entrada hasta el final de ese día", () => {
    expect(rangoSalida(en("23:36:00"), null, despues)).toEqual({ desde: "23:37", hasta: "23:59" });
    expect(rangoSalida(en("08:00:40"), null, despues)).toEqual({ desde: "08:01", hasta: "23:59" });
  });

  it("termina antes de la siguiente marcación del día", () => {
    expect(rangoSalida(en("08:00:00"), en("13:00:00"), despues)).toEqual({ desde: "08:01", hasta: "12:59" });
    expect(rangoSalida(en("08:00:00"), en("13:00:30"), despues)).toEqual({ desde: "08:01", hasta: "13:00" });
  });

  it("hoy no pasa de este momento", () => {
    expect(rangoSalida(en("08:00:00"), null, en("10:15:30"))).toEqual({ desde: "08:01", hasta: "10:15" });
  });

  it("sin minutos posibles devuelve null", () => {
    expect(rangoSalida(en("23:59:10"), null, despues)).toBeNull();
    expect(rangoSalida(en("08:00:00"), en("08:00:50"), despues)).toBeNull();
  });
});
