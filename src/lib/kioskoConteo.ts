const numberFormat = new Intl.NumberFormat("es-CO");

/** Texto de la tarjeta de sede: «2 · 1 en línea», o «Ninguno» sin kioskos. */
export function textoKioskosSede(conteo: { total: number; enLinea: number } | undefined): string {
  if (!conteo || conteo.total === 0) return "Ninguno";
  return `${numberFormat.format(conteo.total)} · ${numberFormat.format(conteo.enLinea)} en línea`;
}
