/** Un kiosko está «en línea» si avisó en los últimos 3 minutos. */
export const EN_LINEA_MS = 3 * 60_000;

/** Cada cuánto avisa el kiosko que sigue abierto (menos que EN_LINEA_MS). */
export const AVISO_ACTIVIDAD_MS = 60_000;

export function estaEnLinea(ultimaActividad: Date, ahora: Date): boolean {
  return ahora.getTime() - ultimaActividad.getTime() < EN_LINEA_MS;
}

export function nombreKiosko(numero: number | null): string {
  return numero === null ? "Sin registrar" : `Kiosko ${numero}`;
}

/**
 * Texto del kiosko en su propia pantalla (maqueta 1c: «SEDE CENTRO · PUNTO 2»;
 * las mayúsculas las pone el estilo). Un kiosko sin registrar no muestra nada.
 */
export function ubicacionKiosko(identidad: { numero: number | null; sede: string | null } | null): string | null {
  if (identidad?.numero == null) return null;
  const punto = `Punto ${identidad.numero}`;
  return identidad.sede ? `${identidad.sede} · ${punto}` : punto;
}

export interface KioskoValues {
  numero: number;
  sedeId: number | null;
}

export type KioskoField = keyof KioskoValues;

export type KioskoParseResult =
  | { ok: true; value: KioskoValues }
  | { ok: false; errors: Partial<Record<KioskoField, string>> };

const ENTERO = /^\d+$/;

/** Valida el formulario de un kiosko; los mensajes van directo a la coordinadora. */
export function parseKioskoForm(input: Partial<Record<KioskoField, unknown>>): KioskoParseResult {
  const errors: Partial<Record<KioskoField, string>> = {};

  const numeroTexto = typeof input.numero === "string" ? input.numero.trim() : "";
  const numero = ENTERO.test(numeroTexto) ? Number(numeroTexto) : Number.NaN;
  if (!(numero >= 1 && numero <= 999)) errors.numero = "Escribe un número entero entre 1 y 999.";

  const sedeTexto = typeof input.sedeId === "string" ? input.sedeId.trim() : "";
  let sedeId: number | null = null;
  if (sedeTexto !== "") {
    if (ENTERO.test(sedeTexto) && Number(sedeTexto) > 0) sedeId = Number(sedeTexto);
    else errors.sedeId = "Elige una sede de la lista.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { numero, sedeId } };
}
