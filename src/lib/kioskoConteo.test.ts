import { describe, expect, it } from "vitest";
import { textoKioskosSede } from "./kioskoConteo";

describe("textoKioskosSede", () => {
  it("dice cuántos kioskos tiene la sede y cuántos están en línea", () => {
    expect(textoKioskosSede({ total: 2, enLinea: 1 })).toBe("2 · 1 en línea");
  });

  it("muestra el cero en línea cuando ninguno avisó", () => {
    expect(textoKioskosSede({ total: 3, enLinea: 0 })).toBe("3 · 0 en línea");
  });

  it("dice «Ninguno» cuando la sede no tiene kioskos", () => {
    expect(textoKioskosSede(undefined)).toBe("Ninguno");
    expect(textoKioskosSede({ total: 0, enLinea: 0 })).toBe("Ninguno");
  });
});
