"use client";

import { useRouter } from "next/navigation";
import { type FilterBarDef, FilterBar } from "@/components/admin/filter-bar";
import { type Params, buildHref } from "@/lib/reportes/href";
import { MARCACIONES_ORDER, MARCACIONES_PATH } from "./params";


interface Opcion {
  value: string;
  label: string;
}

interface Def {
  key: "sede" | "institucion";
  label: string;
  options: Opcion[];
}

/** Filtros de Sede e Institución, con la misma barra que Usuarios y Reportes. */
export function FiltrosMarcaciones({ params, defs }: { params: Params; defs: Def[] }) {
  const router = useRouter();
  const hrefWith = (changes: Params) => buildHref(MARCACIONES_PATH, params, changes, { order: MARCACIONES_ORDER });

  const defsBar: FilterBarDef[] = defs.map((def) => {
    const raw = params[def.key];
    const value = raw === undefined || raw === "" ? undefined : String(raw);
    return { ...def, value, applied: value !== undefined, removeHref: hrefWith({ [def.key]: undefined }) };
  });

  return (
    <FilterBar
      defs={defsBar}
      onPick={(key, value) => router.push(hrefWith({ [key]: value }))}
      clearHref={hrefWith({ sede: undefined, institucion: undefined })}
    />
  );
}
