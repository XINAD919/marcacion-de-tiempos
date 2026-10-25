"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { type FilterBarDef, FilterBar } from "@/components/admin/filter-bar";
import { type Params, buildHref } from "@/lib/reportes/href";
import { cn } from "@/lib/utils";

const SEARCH_DEBOUNCE_MS = 300;

export interface FilterOption { value: string; label: string; chip?: string; }
export interface FilterDef { key: string; label: string; options: FilterOption[]; offValue?: string; }

const SEARCH = {
  light: "border-input bg-row-alt text-navy placeholder:text-navy/50 focus-visible:border-navy focus-visible:ring-navy/15",
  dark: "border-white/25 bg-white/10 text-white placeholder:text-white/60 focus-visible:border-white focus-visible:ring-white/25",
} as const;

export function FiltersBar({
  basePath, order, params, defaults, defs, tone = "light", aside,
}: {
  basePath: string; order: readonly string[]; params: Params;
  defaults?: Record<string, string>; defs: FilterDef[]; tone?: keyof typeof SEARCH;
  /** Va a la derecha de los filtros (ver FilterBar). */
  aside?: ReactNode;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(String(params.q ?? ""));
  const hrefWith = (changes: Params) => buildHref(basePath, params, changes, { order, defaults });

  useEffect(() => {
    if (query.trim() === String(params.q ?? "")) return;
    const timeout = setTimeout(() => {
      router.replace(buildHref(basePath, params, { q: query.trim() || undefined }, { order, defaults }));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [query, params, basePath, order, defaults, router]);

  const defsBar: FilterBarDef[] = defs.map((def) => {
    const raw = params[def.key];
    const value = raw === undefined || raw === "" ? undefined : String(raw);
    // Sin «apagado», el valor por defecto no es un filtro que se pueda quitar.
    const applied = value !== undefined && value !== def.offValue && (def.offValue !== undefined || value !== defaults?.[def.key]);
    return {
      key: def.key,
      label: def.label,
      options: def.options,
      value,
      applied,
      chip: def.options.find((option) => option.value === value)?.chip,
      removeHref: hrefWith({ [def.key]: def.offValue }),
    };
  });

  const clearHref = hrefWith({ q: undefined, ...Object.fromEntries(defs.map((def) => [def.key, def.offValue])) });

  return (
    <FilterBar defs={defsBar} onPick={(key, value) => router.push(hrefWith({ [key]: value }))} clearHref={clearHref} tone={tone} aside={aside}>
      <input
        type="search" value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar por nombre o cédula…" aria-label="Buscar por nombre o cédula"
        className={cn("h-10.5 w-full max-w-72 rounded-lg border-[1.5px] px-3.5 text-sm outline-none focus-visible:ring-3", SEARCH[tone])}
      />
    </FilterBar>
  );
}
