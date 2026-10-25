"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { cn } from "cn"

export interface SelectOption {
  value: string
  label: string
  /** Texto tenue a la derecha, p. ej. «inactiva». */
  meta?: string
}

const TONES = {
  light: "border-input bg-white text-navy hover:bg-bone-2 focus-visible:border-navy focus-visible:ring-navy/15 data-popup-open:border-navy data-popup-open:ring-3 data-popup-open:ring-navy/15",
  dark: "border-white/30 bg-transparent text-white hover:bg-white/10 focus-visible:border-white focus-visible:ring-white/25 data-popup-open:border-white",
} as const

const SIZES = {
  default: "h-11 px-3.5 text-[14.5px]",
  sm: "h-10.5 px-3.5 text-sm font-medium",
} as const

export interface SelectProps {
  options: SelectOption[]
  id?: string
  /** Nombre del campo oculto que se envía con el formulario. */
  name?: string
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
  placeholder?: string
  /** Reemplaza el valor mostrado en el botón (los filtros muestran siempre su etiqueta). */
  label?: React.ReactNode
  disabled?: boolean
  invalid?: boolean
  "aria-label"?: string
  "aria-describedby"?: string
  tone?: keyof typeof TONES
  size?: keyof typeof SIZES
  className?: string
}

/**
 * Desplegable con la marca (AGENTS.md › Patrones de UI). Lista propia en vez de
 * la nativa del sistema; el valor viaja en un campo oculto con `name`.
 */
function Select({
  options,
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Elige una opción",
  label,
  disabled,
  invalid,
  tone = "light",
  size = "default",
  className,
  ...aria
}: SelectProps) {
  const items = React.useMemo(() => options.map(({ value, label }) => ({ value, label })), [options])
  const controlled = value !== undefined ? { value: value || null } : { defaultValue: defaultValue || null }

  return (
    <SelectPrimitive.Root
      items={items}
      name={name}
      disabled={disabled || options.length === 0}
      onValueChange={(next) => onValueChange?.((next as string | null) ?? null)}
      {...controlled}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-invalid={invalid || undefined}
        {...aria}
        className={cn(
          "flex w-full min-w-0 cursor-pointer items-center justify-between gap-2.5 rounded-lg border-[1.5px] text-left transition-colors outline-none focus-visible:ring-3 data-disabled:cursor-default data-disabled:opacity-60 aria-invalid:border-brand-red aria-invalid:ring-3 aria-invalid:ring-brand-red/15",
          TONES[tone],
          SIZES[size],
          className
        )}
      >
        {label ?? (
          <SelectPrimitive.Value
            placeholder={placeholder}
            className={cn("truncate", tone === "light" ? "data-placeholder:text-navy/45" : "data-placeholder:text-white/70")}
          />
        )}
        <SelectPrimitive.Icon className="flex shrink-0 transition-transform data-popup-open:rotate-180">
          <ChevronDownIcon aria-hidden className={cn("size-4", tone === "light" ? "text-navy/60" : "text-white/80")} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner sideOffset={6} align="start" alignItemWithTrigger={false} className="z-50 outline-none">
          <SelectPrimitive.Popup className="max-h-[min(22rem,var(--available-height))] min-w-(--anchor-width) overflow-y-auto rounded-[10px] border border-border bg-white p-1.5 text-navy shadow-[0_12px_32px_rgba(19,30,61,.16)] outline-none">
            <SelectPrimitive.List>
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  className="flex cursor-default items-center justify-between gap-4 rounded-md px-2.5 py-2.25 text-[14.5px] outline-none select-none data-highlighted:bg-bone-2 data-selected:font-semibold"
                >
                  <SelectPrimitive.ItemText className="truncate">{option.label}</SelectPrimitive.ItemText>
                  <span className="flex shrink-0 items-center gap-2">
                    {option.meta && <span className="text-[12.5px] font-normal text-navy/55">{option.meta}</span>}
                    <SelectPrimitive.ItemIndicator>
                      <CheckIcon aria-hidden className="size-4 text-brand-red-ink" strokeWidth={2.5} />
                    </SelectPrimitive.ItemIndicator>
                  </span>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}

export { Select }
