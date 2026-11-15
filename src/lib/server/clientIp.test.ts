import { describe, expect, it } from "vitest";
import { clientIp } from "./clientIp";

function headers(xff?: string) {
  return new Headers(xff === undefined ? {} : { "x-forwarded-for": xff });
}

describe("clientIp", () => {
  it("devuelve la IP cuando hay una sola", () => {
    expect(clientIp(headers("192.168.1.23"))).toBe("192.168.1.23");
  });

  it("toma la última de la lista: es la que agregó el proxy, las anteriores las puede inventar el cliente", () => {
    expect(clientIp(headers("10.0.0.99, 192.168.1.23"))).toBe("192.168.1.23");
    expect(clientIp(headers("1.1.1.1,192.168.1.23 "))).toBe("192.168.1.23");
  });

  it("quita el puerto que ARR puede agregar", () => {
    expect(clientIp(headers("192.168.1.23:54012"))).toBe("192.168.1.23");
    expect(clientIp(headers("[fe80::1]:54012"))).toBe("fe80::1");
  });

  it("normaliza IPv4 escrita como IPv6", () => {
    expect(clientIp(headers("::ffff:192.168.1.23"))).toBe("192.168.1.23");
    expect(clientIp(headers("::FFFF:192.168.1.23"))).toBe("192.168.1.23");
  });

  it("quita el identificador de zona de una IPv6 local (fe80::1%12)", () => {
    expect(clientIp(headers("fe80::1%12"))).toBe("fe80::1");
    expect(clientIp(headers("[fe80::1%eth0]:54012"))).toBe("fe80::1");
  });

  it("deja IPv6 tal cual, en minúsculas", () => {
    expect(clientIp(headers("::1"))).toBe("::1");
    expect(clientIp(headers("FE80::1"))).toBe("fe80::1");
  });

  it("devuelve null si no hay encabezado, viene vacío o no parece una IP", () => {
    expect(clientIp(headers())).toBeNull();
    expect(clientIp(headers(""))).toBeNull();
    expect(clientIp(headers(" , "))).toBeNull();
    expect(clientIp(headers("unknown"))).toBeNull();
    expect(clientIp(headers("192.168.1.23; DROP TABLE"))).toBeNull();
    expect(clientIp(headers("1".repeat(60)))).toBeNull();
  });
});
