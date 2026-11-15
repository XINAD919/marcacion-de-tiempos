import { Prisma } from "@prisma/client";
import { type KioskoField, type KioskoValues, estaEnLinea } from "@/lib/kioskos";
import { clientIp } from "./clientIp";
import { prisma } from "./prisma";

/** Lo que el kiosko necesita saber de sí mismo para mostrarlo en pantalla. */
export interface KioskoIdentidad {
  id: number;
  numero: number | null;
  sede: string | null;
}

const IDENTIDAD_SELECT = {
  id: true,
  numero: true,
  sede: { select: { nombre: true } },
} satisfies Prisma.KioskoSelect;

/**
 * Kiosko de esa IP (lo crea «sin registrar» si es la primera vez) y anota su
 * actividad. Lo llaman las marcaciones y el aviso periódico del kiosko.
 */
export async function identificarKiosko(ip: string, ahora = new Date()): Promise<KioskoIdentidad> {
  const tocar = () =>
    prisma.kiosko.upsert({
      where: { ip },
      create: { ip, detectadoEn: ahora, ultimaActividad: ahora },
      update: { ultimaActividad: ahora },
      select: IDENTIDAD_SELECT,
    });

  let fila;
  try {
    fila = await tocar();
  } catch (error) {
    // Dos peticiones de un kiosko nuevo a la vez: la segunda choca con el
    // UNIQUE de la IP. Para entonces la fila ya existe y basta con actualizarla.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    fila = await tocar();
  }
  return { id: fila.id, numero: fila.numero, sede: fila.sede?.nombre ?? null };
}

/** Sin IP en la petición: la marcación se guarda igual, sin kiosko. */
export const ORIGEN_SIN_IP = "sin-ip";

/**
 * De dónde viene una marcación del kiosko: `deviceId` guarda la IP y
 * `kioskoId` el kiosko. Un kiosko sin registrar marca igual (se avisa en
 * Configuración); el `deviceId` que mande el navegador se ignora.
 */
export async function origenMarcacion(headers: Headers): Promise<{ deviceId: string; kioskoId: number | null }> {
  const ip = clientIp(headers);
  if (!ip) return { deviceId: ORIGEN_SIN_IP, kioskoId: null };
  try {
    const kiosko = await identificarKiosko(ip);
    return { deviceId: ip, kioskoId: kiosko.id };
  } catch (error) {
    // Saber el kiosko es un dato extra: nunca debe impedir que alguien marque.
    console.error(`[marcacion] No se pudo identificar el kiosko ip=${ip}`, error);
    return { deviceId: ip, kioskoId: null };
  }
}

export interface KioskoFila {
  id: number;
  ip: string;
  numero: number | null;
  sedeId: number | null;
  sedeNombre: string | null;
  /** ISO: viaja tal cual a componentes de cliente. */
  detectadoEn: string;
  ultimaActividad: string;
  enLinea: boolean;
}

/** Registrados por número; después los sin registrar, el más reciente primero. */
export async function listKioskos(ahora = new Date()): Promise<KioskoFila[]> {
  const filas = await prisma.kiosko.findMany({ include: { sede: { select: { nombre: true } } } });
  return filas
    .toSorted((a, b) => {
      if (a.numero !== null && b.numero !== null) return a.numero - b.numero;
      if (a.numero !== null) return -1;
      if (b.numero !== null) return 1;
      return b.ultimaActividad.getTime() - a.ultimaActividad.getTime();
    })
    .map((fila) => ({
      id: fila.id,
      ip: fila.ip,
      numero: fila.numero,
      sedeId: fila.sedeId,
      sedeNombre: fila.sede?.nombre ?? null,
      detectadoEn: fila.detectadoEn.toISOString(),
      ultimaActividad: fila.ultimaActividad.toISOString(),
      enLinea: estaEnLinea(fila.ultimaActividad, ahora),
    }));
}

export type GuardarKioskoResult =
  | { ok: true }
  | { ok: false; errors: Partial<Record<KioskoField, string>> }
  | { ok: false; message: string };

/** Asigna número y sede. El número no se repite entre kioskos. */
export async function guardarKiosko(id: number, values: KioskoValues): Promise<GuardarKioskoResult> {
  const kiosko = await prisma.kiosko.findUnique({ where: { id }, select: { sedeId: true } });
  if (!kiosko) return { ok: false, message: "Este kiosko ya no existe. Recarga la página." };

  const errors: Partial<Record<KioskoField, string>> = {};
  const repetido = await prisma.kiosko.findFirst({
    where: { numero: values.numero, id: { not: id } },
    select: { id: true },
  });
  if (repetido) errors.numero = `Ya hay un kiosko con el número ${values.numero}.`;

  // Una sede inactiva no se ofrece, pero quien ya la tenía la conserva.
  if (values.sedeId !== null && values.sedeId !== kiosko.sedeId) {
    const sede = await prisma.sede.findUnique({ where: { id: values.sedeId }, select: { activa: true } });
    if (!sede?.activa) errors.sedeId = "Elige una sede activa de la lista.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  await prisma.kiosko.update({ where: { id }, data: { numero: values.numero, sedeId: values.sedeId } });
  return { ok: true };
}

/** Kioskos registrados por sede, con cuántos están en línea (una sola consulta). */
export async function conteoKioskosPorSede(ahora = new Date()): Promise<Map<number, { total: number; enLinea: number }>> {
  const filas = await prisma.kiosko.findMany({
    where: { numero: { not: null }, sedeId: { not: null } },
    select: { sedeId: true, ultimaActividad: true },
  });
  const conteo = new Map<number, { total: number; enLinea: number }>();
  for (const fila of filas) {
    if (fila.sedeId === null) continue;
    const actual = conteo.get(fila.sedeId) ?? { total: 0, enLinea: 0 };
    actual.total += 1;
    if (estaEnLinea(fila.ultimaActividad, ahora)) actual.enLinea += 1;
    conteo.set(fila.sedeId, actual);
  }
  return conteo;
}
