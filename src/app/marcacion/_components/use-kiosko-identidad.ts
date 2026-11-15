"use client";

import { useEffect, useState } from "react";
import { AVISO_ACTIVIDAD_MS } from "@/lib/kioskos";

export interface KioskoIdentidad {
  numero: number | null;
  sede: string | null;
}

function esIdentidad(valor: unknown): valor is KioskoIdentidad {
  if (typeof valor !== "object" || valor === null) return false;
  const { numero, sede } = valor as Record<string, unknown>;
  return (numero === null || typeof numero === "number") && (sede === null || typeof sede === "string");
}

/**
 * Avisa al servidor que el kiosko sigue abierto (al cargar y cada minuto) y
 * devuelve quién es según su IP. Si el aviso falla no pasa nada: el kiosko
 * sigue marcando y conserva la última identidad conocida.
 */
export function useKioskoIdentidad(): KioskoIdentidad | null {
  const [identidad, setIdentidad] = useState<KioskoIdentidad | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function avisar() {
      try {
        const response = await fetch("/api/marcacion/kiosko", { method: "POST" });
        if (!response.ok) return;
        const data: unknown = await response.json();
        if (!cancelled && esIdentidad(data)) setIdentidad({ numero: data.numero, sede: data.sede });
      } catch {
        // Sin red o servidor caído: se reintenta en el siguiente aviso.
      }
    }

    void avisar();
    const id = setInterval(() => void avisar(), AVISO_ACTIVIDAD_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return identidad;
}
