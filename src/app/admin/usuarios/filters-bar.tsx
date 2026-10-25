"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type FilterBarDef, FilterBar } from "@/components/admin/filter-bar";
import { type Filters, hrefWith } from "@/lib/usuarios/filters";

const SEARCH_DEBOUNCE_MS = 300;

interface FilterDef {
  key: "tipo" | "institucion" | "sede" | "estado";
  label: string;
  options: { value: string; label: string }[];
}

/**
 * Búsqueda y filtros de Usuarios; los chips de lo aplicado los pinta FilterBar.
 */
export function FiltersBar({ filters, defs }: { filters: Filters; defs: FilterDef[] }) {
  const router = useRouter();
  const [query, setQuery] = useState(filters.q ?? "");

  // Búsqueda mientras se escribe, sin recargar en cada tecla.
  useEffect(() => {
    if (query.trim() === (filters.q ?? "")) return;
    const timeout = setTimeout(() => {
      router.replace(hrefWith(filters, { q: query.trim() || undefined }));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [query, filters, router]);

  const defsBar: FilterBarDef[] = defs.map((def) => {
    const value = filters[def.key] ? String(filters[def.key]) : undefined;
    return { ...def, value, applied: value !== undefined, removeHref: hrefWith(filters, { [def.key]: undefined }) };
  });
  const clearHref = hrefWith(filters, { q: undefined, ...Object.fromEntries(defs.map((def) => [def.key, undefined])) });

  return (
    <FilterBar defs={defsBar} onPick={(key, value) => router.push(hrefWith(filters, { [key]: value }))} clearHref={clearHref}>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar por nombre o cédula…"
        aria-label="Buscar por nombre o cédula"
        className="h-10.5 w-full max-w-82 rounded-lg border-[1.5px] border-input bg-row-alt px-3.5 text-sm text-navy outline-none placeholder:text-navy/50 focus-visible:border-navy focus-visible:ring-3 focus-visible:ring-navy/15"
      />

    </FilterBar>
  );
}
