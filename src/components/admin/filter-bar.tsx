"use client";

import Link from "next/link";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { type SelectOption, Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface FilterBarDef {
  key: string;
  label: string;
  options: SelectOption[];
  /** Valor elegido hoy (también el por defecto, que no cuenta como aplicado). */
  value?: string;
  applied: boolean;
  /** Texto del chip; por defecto «Etiqueta: opción». */
  chip?: string;
  removeHref: string;
}

const TONES = {
  light: {
    count: "bg-navy text-white",
    label: "text-navy/55",
    chip: "border-navy bg-white text-navy",
    chipKey: "text-navy/60",
    remove: "bg-bone-2 text-navy hover:bg-navy hover:text-white",
    clear: "text-brand-red-ink",
    rule: "border-border",
  },
  dark: {
    count: "bg-white text-navy",
    label: "text-white/72",
    chip: "border-white/60 bg-white/10 text-white",
    chipKey: "text-white/72",
    remove: "bg-white/15 text-white hover:bg-white hover:text-navy",
    clear: "text-white underline-offset-4",
    rule: "border-white/20",
  },
} as const;

/** El texto que dice el chip de un filtro aplicado. */
export function chipText(def: FilterBarDef): { key: string; value: string } {
  if (def.chip) return { key: "", value: def.chip };
  const option = def.options.find((item) => item.value === def.value);
  return { key: `${def.label}:`, value: option?.label ?? def.value ?? "" };
}

/**
 * Filtros siempre visibles bajo el título (AGENTS.md › Patrones de UI): los
 * desplegables no se mueven y lo aplicado baja a una fila de chips con ✕.
 */
export function FilterBar({
  defs,
  onPick,
  clearHref,
  tone = "light",
  aside,
  children,
}: {
  defs: FilterBarDef[];
  onPick: (key: string, value: string) => void;
  /** Adónde lleva «Quitar todos». */
  clearHref: string;
  tone?: keyof typeof TONES;
  /** La búsqueda, antes de los desplegables. */
  children?: ReactNode;
  /** Lo que va a la derecha de los controles (un contador, cómo agrupar). */
  aside?: ReactNode;
}) {
  const styles = TONES[tone];
  const applied = defs.filter((def) => def.applied);

  return (
    <div className="flex w-full flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        {children}
        {defs.map((def) => (
          <Select
            key={def.key}
            aria-label={def.label}
            options={def.options}
            value={def.value ?? null}
            onValueChange={(value) => value && value !== def.value && onPick(def.key, value)}
            tone={tone}
            size="sm"
            className="w-auto"
            label={
              <span className="flex items-center gap-2 whitespace-nowrap">
                {def.label}
                {def.applied && (
                  <span aria-hidden className={cn("rounded-full px-1.75 text-[11.5px] leading-4.5 font-bold tabular-nums", styles.count)}>
                    1
                  </span>
                )}
              </span>
            }
          />
        ))}
        {aside && <div className="ml-auto flex items-center gap-2.5">{aside}</div>}
      </div>
      {applied.length > 0 && <FilterChips defs={applied} clearHref={clearHref} tone={tone} />}
    </div>
  );
}

/** «Filtrando por» + un chip por filtro aplicado y «Quitar todos». */
export function FilterChips({ defs, clearHref, tone = "light" }: { defs: FilterBarDef[]; clearHref: string; tone?: keyof typeof TONES }) {
  const styles = TONES[tone];
  return (
    <div className={cn("flex flex-wrap items-center gap-2 border-t pt-3.5", styles.rule)}>
      <span className={cn("mr-1 text-[12.5px] font-semibold", styles.label)}>Filtrando por</span>
      <ul className="contents">
        {defs.map((def) => {
          const text = chipText(def);
          const full = [text.key, text.value].filter(Boolean).join(" ");
          return (
            <li key={def.key} className={cn("inline-flex h-8 items-center gap-2 rounded-full border-[1.5px] pr-1 pl-3 text-[13.5px]", styles.chip)}>
              {text.key && <span className={styles.chipKey}>{text.key}</span>}
              <span className="font-semibold">{text.value}</span>
              <Link
                href={def.removeHref}
                aria-label={`Quitar filtro ${full}`}
                className={cn("inline-flex size-6 items-center justify-center rounded-full transition-colors", styles.remove)}
              >
                <XIcon aria-hidden className="size-3.5" strokeWidth={2.5} />
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href={clearHref} className={cn("ml-1.5 text-[13.5px] font-semibold hover:underline", styles.clear)}>
        Quitar todos
      </Link>
    </div>
  );
}
