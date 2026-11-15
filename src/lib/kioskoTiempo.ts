const ZONA = "America/Bogota";
const DIA_MS = 24 * 60 * 60_000;

// Clave del día en Bogotá ("2026-11-14"): en-CA ya da año-mes-día.
const diaFormat = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });
const horaFormat = new Intl.DateTimeFormat("es-CO", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const fechaFormat = new Intl.DateTimeFormat("es-CO", { timeZone: ZONA, day: "numeric", month: "short", year: "numeric" });

/**
 * «Última actividad» de un kiosko en Configuración: «hace un momento»,
 * «hace 2 min», «hoy 08:14», «ayer 17:30» o la fecha. Se calcula con un
 * `ahora` fijo (el del servidor) para que servidor y navegador digan lo mismo.
 */
export function textoUltimaActividad(ultima: Date, ahora: Date): string {
  const minutos = Math.floor((ahora.getTime() - ultima.getTime()) / 60_000);
  if (minutos < 1) return "hace un momento";
  if (minutos < 60) return `hace ${minutos} min`;

  const dia = diaFormat.format(ultima);
  if (dia === diaFormat.format(ahora)) return `hoy ${horaFormat.format(ultima)}`;
  // Bogotá no tiene horario de verano: el día anterior está siempre 24 h atrás.
  if (dia === diaFormat.format(new Date(ahora.getTime() - DIA_MS))) return `ayer ${horaFormat.format(ultima)}`;
  return fechaFormat.format(ultima);
}
