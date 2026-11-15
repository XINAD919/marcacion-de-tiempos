const MAX_IP_LENGTH = 45; // la forma más larga de una IPv6 escrita
const IP_CHARS = /^[0-9a-f:.]+$/;
const IPV4_WITH_PORT = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/;
const BRACKETED_IPV6 = /^\[([0-9a-f:.]+)(?:%[^\]]*)?\](?::\d+)?$/;
// Identificador de zona de una IPv6 local («fe80::1%12»): no identifica al equipo.
const ZONE_ID = /^([0-9a-f:.]*:[0-9a-f:.]*)%[\w.-]+$/;
const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/;

/**
 * IP del equipo que hace la petición, para identificar el kiosko.
 *
 * Toma la ÚLTIMA entrada de `x-forwarded-for`: es la que agregó nuestro proxy
 * (IIS o nginx); las anteriores las puede escribir cualquier cliente. Sin
 * proxy, Next llena el encabezado con la IP del socket solo si no venía. Next
 * escucha en 127.0.0.1, así que en producción nadie se salta el proxy.
 */
export function clientIp(headers: Headers): string | null {
  const entries = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const last = entries.at(-1)?.toLowerCase();
  if (!last || last.length > MAX_IP_LENGTH + 8) return null;

  const ip =
    BRACKETED_IPV6.exec(last)?.[1] ??
    IPV4_WITH_PORT.exec(last)?.[1] ??
    ZONE_ID.exec(last)?.[1] ??
    last;
  const normalized = IPV4_MAPPED.exec(ip)?.[1] ?? ip;

  if (normalized.length > MAX_IP_LENGTH || !IP_CHARS.test(normalized)) return null;
  return normalized;
}
