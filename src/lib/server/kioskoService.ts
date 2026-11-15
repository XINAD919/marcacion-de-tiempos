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
 *
 * Si coordinación lo había dado de baja, vuelve como uno nuevo sin registrar:
 * sin número ni sede (el número pudo pasar a otro kiosko) y detectado ahora.
 */
export async function identificarKiosko(ip: string, ahora = new Date()): Promise<KioskoIdentidad> {
  const tocar = () =>
    prisma.kiosko.upsert({
      where: { ip },
      create: { ip, detectadoEn: ahora, ultimaActividad: ahora },
      update: { ultimaActividad: ahora },
      select: { ...IDENTIDAD_SELECT, dadoDeBajaEn: true },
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

  if (fila.dadoDeBajaEn !== null) {
    // Condicionado a que siga dado de baja: si dos peticiones llegan a la vez,
    // o coordinación ya lo registró de nuevo, la segunda no borra nada.
    await prisma.kiosko.updateMany({
      where: { id: fila.id, dadoDeBajaEn: { not: null } },
      data: { dadoDeBajaEn: null, numero: null, sedeId: null, detectadoEn: ahora, ultimaActividad: ahora },
    });
    return { id: fila.id, numero: null, sede: null };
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

/**
 * Kioskos activos (no dados de baja): registrados por número; después los sin
 * registrar, el más reciente primero.
 */
export async function listKioskos(ahora = new Date()): Promise<KioskoFila[]> {
  const filas = await prisma.kiosko.findMany({
    where: { dadoDeBajaEn: null },
    include: { sede: { select: { nombre: true } } },
  });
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

export interface KioskoDadoDeBaja {
  id: number;
  ip: string;
  /** El número que tenía cuando se dio de baja (ya puede tenerlo otro kiosko). */
  numero: number | null;
  /** ISO: viaja tal cual a componentes de cliente. */
  dadoDeBajaEn: string;
}

/** Kioskos dados de baja, el más reciente primero. Solo para consulta. */
export async function listKioskosDadosDeBaja(): Promise<KioskoDadoDeBaja[]> {
  const filas = await prisma.kiosko.findMany({
    where: { dadoDeBajaEn: { not: null } },
    select: { id: true, ip: true, numero: true, dadoDeBajaEn: true },
    orderBy: [{ dadoDeBajaEn: "desc" }, { id: "desc" }],
  });
  return filas.map((fila) => ({
    id: fila.id,
    ip: fila.ip,
    numero: fila.numero,
    // El filtro garantiza la fecha; el tipo de Prisma no lo sabe.
    dadoDeBajaEn: (fila.dadoDeBajaEn ?? new Date(0)).toISOString(),
  }));
}

const KIOSKO_YA_NO_EXISTE = "Este kiosko ya no existe. Recarga la página.";

export type GuardarKioskoResult =
  | { ok: true }
  | { ok: false; errors: Partial<Record<KioskoField, string>> }
  | { ok: false; message: string };

/** Asigna número y sede. El número no se repite entre kioskos activos. */
export async function guardarKiosko(id: number, values: KioskoValues): Promise<GuardarKioskoResult> {
  const kiosko = await prisma.kiosko.findUnique({ where: { id }, select: { sedeId: true, dadoDeBajaEn: true } });
  if (!kiosko || kiosko.dadoDeBajaEn !== null) return { ok: false, message: KIOSKO_YA_NO_EXISTE };

  const errors: Partial<Record<KioskoField, string>> = {};
  // Un kiosko dado de baja deja libre su número.
  const repetido = await prisma.kiosko.findFirst({
    where: { numero: values.numero, id: { not: id }, dadoDeBajaEn: null },
    select: { id: true },
  });
  if (repetido) errors.numero = `Ya hay un kiosko con el número ${values.numero}.`;

  // Una sede inactiva no se ofrece, pero quien ya la tenía la conserva.
  if (values.sedeId !== null && values.sedeId !== kiosko.sedeId) {
    const sede = await prisma.sede.findUnique({ where: { id: values.sedeId }, select: { activa: true } });
    if (!sede?.activa) errors.sedeId = "Elige una sede activa de la lista.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  // Condicional: si alguien lo dio de baja mientras tanto, no se reactiva por aquí.
  const { count } = await prisma.kiosko.updateMany({
    where: { id, dadoDeBajaEn: null },
    data: { numero: values.numero, sedeId: values.sedeId },
  });
  if (count === 0) return { ok: false, message: KIOSKO_YA_NO_EXISTE };
  return { ok: true };
}

/** Kioskos registrados y activos por sede, con cuántos están en línea (una sola consulta). */
export async function conteoKioskosPorSede(ahora = new Date()): Promise<Map<number, { total: number; enLinea: number }>> {
  const filas = await prisma.kiosko.findMany({
    where: { numero: { not: null }, sedeId: { not: null }, dadoDeBajaEn: null },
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

export type DarDeBajaKioskoResult = { ok: true } | { ok: false; message: string };

/**
 * Da de baja un kiosko que ya no existe: deja de contar y su número queda
 * libre. La fila no se borra (la referencian sus marcaciones). Darlo de baja
 * otra vez no cambia la fecha.
 */
export async function darDeBajaKiosko(id: number, ahora = new Date()): Promise<DarDeBajaKioskoResult> {
  const { count } = await prisma.kiosko.updateMany({ where: { id, dadoDeBajaEn: null }, data: { dadoDeBajaEn: ahora } });
  if (count > 0) return { ok: true };
  const existe = await prisma.kiosko.findUnique({ where: { id }, select: { id: true } });
  return existe ? { ok: true } : { ok: false, message: KIOSKO_YA_NO_EXISTE };
}
