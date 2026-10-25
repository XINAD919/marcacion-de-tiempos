"use client"

import * as React from "react"
import { flushSync } from "react-dom"
import { Popover } from "@base-ui/react/popover"
import { CalendarIcon, ChevronDownIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"
import { cn } from "cn"
import { Calendar } from "@/components/ui/calendar"
import { formatFecha, formatRango, parseFechaEscrita, presetsRango } from "@/lib/client/fechaPicker"
import { parseDayParam, toDayParam } from "@/lib/reportes/dates"

const POPUP =
  "rounded-[10px] border border-border bg-white p-3.5 text-navy shadow-[0_12px_32px_rgba(19,30,61,.16)] outline-none"
const LINK = "text-[13.5px] font-semibold hover:underline"

export interface DatePickerProps {
  id?: string
  /** Nombre del campo oculto que se envía, con la fecha en "YYYY-MM-DD". */
  name?: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
  "aria-label"?: string
  "aria-describedby"?: string
  className?: string
}

/**
 * Fecha sola (maqueta aprobada): se escribe (5/10/2026) o se elige en el
 * calendario, con «Hoy» y «Borrar».
 */
function DatePicker({
  id,
  name,
  value: valueProp,
  defaultValue = "",
  onValueChange,
  placeholder = "dd/mm/aaaa",
  invalid,
  disabled,
  className,
  ...aria
}: DatePickerProps) {
  const [interno, setInterno] = React.useState(defaultValue)
  const value = valueProp ?? interno
  const [texto, setTexto] = React.useState<string | null>(null)
  const [open, setOpen] = React.useState(false)
  const anchorRef = React.useRef<HTMLDivElement>(null)
  const selected = parseDayParam(value) ?? undefined

  const cambiar = (next: string) => {
    if (valueProp === undefined) setInterno(next)
    if (next !== value) onValueChange?.(next)
  }
  const elegir = (next: string) => {
    cambiar(next)
    setOpen(false)
  }

  /** Lo escrito en el campo: si no es una fecha, vuelve a la anterior. */
  const confirmarTexto = () => {
    if (texto === null) return
    const limpio = texto.trim()
    if (limpio === "") cambiar("")
    else {
      const parsed = parseFechaEscrita(limpio)
      if (parsed) cambiar(parsed)
    }
    setTexto(null)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <div ref={anchorRef} className={cn("relative w-full min-w-0", className)}>
        <input
          id={id}
          type="text"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={texto ?? formatFecha(value)}
          onChange={(event) => setTexto(event.target.value)}
          onBlur={confirmarTexto}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            confirmarTexto()
          }}
          aria-invalid={invalid || undefined}
          {...aria}
          className="h-11 w-full min-w-0 rounded-lg border-[1.5px] border-input bg-white py-2 pr-11 pl-3.5 text-[14.5px] text-navy tabular-nums transition-colors outline-none placeholder:text-navy/45 focus-visible:border-navy focus-visible:ring-3 focus-visible:ring-navy/15 disabled:cursor-not-allowed disabled:bg-bone-2 disabled:opacity-60 aria-invalid:border-brand-red aria-invalid:ring-3 aria-invalid:ring-brand-red/15"
        />
        <Popover.Trigger
          disabled={disabled}
          aria-label="Abrir calendario"
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-lg text-navy/60 outline-none hover:text-navy focus-visible:ring-3 focus-visible:ring-navy/15 data-popup-open:text-navy"
        >
          <CalendarIcon aria-hidden className="size-4.5" />
        </Popover.Trigger>
        {name && <input type="hidden" name={name} value={value} />}
      </div>
      <Popover.Portal>
        <Popover.Positioner anchor={anchorRef} sideOffset={6} align="start" className="z-50 outline-none">
          <Popover.Popup className={POPUP}>
            <Popover.Title className="sr-only">{aria["aria-label"] ?? "Elegir fecha"}</Popover.Title>
            <Calendar
              mode="single"
              selected={selected}
              defaultMonth={selected}
              // Volver a tocar el día elegido llega como undefined: se confirma, no se borra.
              onSelect={(date) => (date ? elegir(toDayParam(date)) : setOpen(false))}
              autoFocus
            />
            <div className="mt-2.5 flex justify-between border-t border-border pt-2.5">
              <button type="button" onClick={() => elegir(toDayParam(new Date()))} className={cn(LINK, "text-brand-red-ink")}>
                Hoy
              </button>
              <button type="button" onClick={() => elegir("")} className={cn(LINK, "text-navy/60")}>
                Borrar
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

export interface DateRangePickerProps {
  id?: string
  /** Nombres de los campos ocultos que se envían ("YYYY-MM-DD"). */
  names?: { desde: string; hasta: string }
  defaultValue?: { desde: string; hasta: string }
  onValueChange?: (value: { desde: string; hasta: string }) => void
  /** Fecha de inicio de la persona: agrega el atajo «Desde su inicio». */
  inicio?: string
  /** Al aplicar, envía el formulario que lo contiene (filtros por GET). */
  submitOnApply?: boolean
  /**
   * Cuando el rango vacío significa algo (p. ej. «desde el inicio de cada
   * persona»): su texto, que también se ofrece como atajo para volver a él.
   */
  sinFechas?: string
  placeholder?: string
  "aria-label"?: string
  className?: string
}

/**
 * Rango de fechas (maqueta aprobada): atajos a la izquierda, dos meses, primer
 * clic = desde y segundo = hasta; no cambia nada hasta «Aplicar».
 */
function DateRangePicker({
  id,
  names,
  defaultValue = { desde: "", hasta: "" },
  onValueChange,
  inicio,
  submitOnApply,
  sinFechas,
  placeholder = sinFechas ?? "Elige las fechas",
  className,
  ...aria
}: DateRangePickerProps) {
  const [value, setValue] = React.useState(defaultValue)
  const [borrador, setBorrador] = React.useState<DateRange | undefined>()
  const [mes, setMes] = React.useState<Date>(() => new Date())
  const [open, setOpen] = React.useState(false)
  const formRef = React.useRef<HTMLDivElement>(null)

  const abrir = (next: boolean) => {
    if (next) {
      const desde = parseDayParam(value.desde) ?? undefined
      setBorrador(desde ? { from: desde, to: parseDayParam(value.hasta) ?? undefined } : undefined)
      setMes(desde ?? new Date())
    }
    setOpen(next)
  }

  const presets = presetsRango(new Date(), inicio)
  const borradorIso = {
    desde: borrador?.from ? toDayParam(borrador.from) : "",
    hasta: borrador?.to ? toDayParam(borrador.to) : "",
  }
  const presetActivo = presets.find((p) => p.desde === borradorIso.desde && p.hasta === borradorIso.hasta)

  const aplicar = (vacio = false) => {
    // Un solo día elegido cuenta como rango de un día.
    const next = vacio ? { desde: "", hasta: "" } : { desde: borradorIso.desde, hasta: borradorIso.hasta || borradorIso.desde }
    flushSync(() => {
      setValue(next)
      setOpen(false)
    })
    onValueChange?.(next)
    if (submitOnApply) formRef.current?.closest("form")?.requestSubmit()
  }

  const texto = formatRango(value.desde, value.hasta)

  return (
    <Popover.Root open={open} onOpenChange={abrir}>
      <div ref={formRef} className={cn("w-fit", className)}>
        <Popover.Trigger
          id={id}
          {...aria}
          className="flex h-11 min-w-72 cursor-pointer items-center gap-2.5 rounded-lg border-[1.5px] border-input bg-white px-3.5 text-[14.5px] text-navy tabular-nums outline-none hover:bg-bone-2 focus-visible:border-navy focus-visible:ring-3 focus-visible:ring-navy/15 data-popup-open:border-navy data-popup-open:ring-3 data-popup-open:ring-navy/15"
        >
          <CalendarIcon aria-hidden className="size-4.5 shrink-0 text-navy/60" />
          <span className={cn("flex-1 text-left", !texto && "text-navy/45")}>{texto || placeholder}</span>
          <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-navy/60" />
        </Popover.Trigger>
        {names && (
          <>
            <input type="hidden" name={names.desde} value={value.desde} />
            <input type="hidden" name={names.hasta} value={value.hasta} />
          </>
        )}
      </div>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} align="start" collisionPadding={16} className="z-50 outline-none">
          <Popover.Popup className={POPUP}>
            <Popover.Title className="sr-only">{aria["aria-label"] ?? "Elegir fechas"}</Popover.Title>
            <div className="flex gap-4">
              <ul aria-label="Atajos" className="flex min-w-38 flex-col gap-0.5 border-r border-border pr-3.5">
                {presets.map((preset) => (
                  <li key={preset.label}>
                    <button
                      type="button"
                      aria-pressed={presetActivo === preset}
                      onClick={() => {
                        const from = parseDayParam(preset.desde)!
                        setBorrador({ from, to: parseDayParam(preset.hasta)! })
                        setMes(from)
                      }}
                      className="w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-bone-2 aria-pressed:bg-bone-2 aria-pressed:font-semibold"
                    >
                      {preset.label}
                    </button>
                  </li>
                ))}
                {sinFechas && (
                  <li>
                    <button
                      type="button"
                      aria-pressed={!value.desde && !borrador}
                      onClick={() => aplicar(true)}
                      className="w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-bone-2 aria-pressed:bg-bone-2 aria-pressed:font-semibold"
                    >
                      {sinFechas}
                    </button>
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    aria-pressed={!presetActivo && Boolean(borrador)}
                    onClick={() => setBorrador(undefined)}
                    className="w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-bone-2 aria-pressed:bg-bone-2 aria-pressed:font-semibold"
                  >
                    Personalizado
                  </button>
                </li>
              </ul>
              <Calendar
                mode="range"
                numberOfMonths={2}
                // Con dos meses, los días de relleno repetirían el rango en ambas grillas.
                showOutsideDays={false}
                resetOnSelect
                selected={borrador}
                onSelect={setBorrador}
                month={mes}
                onMonthChange={setMes}
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-6 border-t border-border pt-3">
              <span className="text-[13.5px] text-navy/70 tabular-nums">
                {formatRango(borradorIso.desde, borradorIso.hasta) || "Elige el primer día"}
              </span>
              <div className="flex gap-2">
                <Popover.Close className="h-9 rounded-md border-[1.5px] border-input px-3.5 text-sm font-semibold hover:bg-bone-2">
                  Cancelar
                </Popover.Close>
                <button
                  type="button"
                  disabled={!borradorIso.desde}
                  onClick={() => aplicar()}
                  className="h-9 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-brand-red-ink disabled:bg-navy/15 disabled:text-navy/45"
                >
                  Aplicar
                </button>
              </div>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

export { DatePicker, DateRangePicker }
