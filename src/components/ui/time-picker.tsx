"use client"

import * as React from "react"
import { Popover } from "@base-ui/react/popover"
import { ChevronDownIcon, ChevronUpIcon, ClockIcon } from "lucide-react"
import { cn } from "cn"
import {
  type Periodo,
  cambiarPeriodo,
  conHora12,
  conMinuto,
  formatHora,
  parseHoraEscrita,
  partesDeHora,
  sumarMinutos,
} from "@/lib/client/horaPicker"

/** Desde dónde arrancan las flechas si el campo está vacío. */
const BASE_VACIA = "08:00"
const REPETIR_TRAS_MS = 400
const REPETIR_CADA_MS = 70

export interface TimePickerProps {
  id?: string
  /** Nombre del campo oculto que se envía, con la hora en "HH:mm" (24 h). */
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

function ahora(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
}

/**
 * Selector de hora (maqueta aprobada «B mejorada»): se escribe directo en el
 * campo (8:07, 1730, 8 pm) o se abre para subir y bajar hora y minuto de 1 en 1.
 */
function TimePicker({
  id,
  name,
  value: valueProp,
  defaultValue = "",
  onValueChange,
  placeholder = "--:--",
  invalid,
  disabled,
  className,
  ...aria
}: TimePickerProps) {
  const [interno, setInterno] = React.useState(defaultValue)
  const value = valueProp ?? interno
  const [texto, setTexto] = React.useState<string | null>(null)
  const [open, setOpen] = React.useState(false)
  const anchorRef = React.useRef<HTMLDivElement>(null)

  const cambiar = (next: string) => {
    if (valueProp === undefined) setInterno(next)
    if (next !== value) onValueChange?.(next)
  }

  /** Lo escrito en el campo cerrado: si no se entiende, vuelve a la hora anterior. */
  const confirmarTexto = () => {
    if (texto === null) return
    const limpio = texto.trim()
    if (limpio === "") cambiar("")
    else {
      const parsed = parseHoraEscrita(limpio)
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
          inputMode="text"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={texto ?? formatHora(value)}
          onChange={(event) => setTexto(event.target.value)}
          onBlur={confirmarTexto}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              confirmarTexto()
            } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault()
              setTexto(null)
              cambiar(sumarMinutos(value || BASE_VACIA, event.key === "ArrowUp" ? 1 : -1))
            }
          }}
          aria-invalid={invalid || undefined}
          {...aria}
          className="h-11 w-full min-w-0 rounded-lg border-[1.5px] border-input bg-white py-2 pr-11 pl-3.5 text-[14.5px] text-navy tabular-nums transition-colors outline-none placeholder:text-navy/45 focus-visible:border-navy focus-visible:ring-3 focus-visible:ring-navy/15 disabled:cursor-not-allowed disabled:bg-bone-2 disabled:opacity-60 aria-invalid:border-brand-red aria-invalid:ring-3 aria-invalid:ring-brand-red/15"
        />
        <Popover.Trigger
          disabled={disabled}
          aria-label={`Elegir ${aria["aria-label"]?.toLowerCase() ?? "hora"}`}
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-lg text-navy/60 outline-none hover:text-navy focus-visible:ring-3 focus-visible:ring-navy/15 data-popup-open:text-navy"
        >
          <ClockIcon aria-hidden className="size-4.5" />
        </Popover.Trigger>
        {name && <input type="hidden" name={name} value={value} />}
      </div>
      <Popover.Portal>
        <Popover.Positioner anchor={anchorRef} sideOffset={6} align="start" className="z-50 outline-none">
          <Popover.Popup className="flex flex-col gap-3.5 rounded-[10px] border border-border bg-white p-4 text-navy shadow-[0_12px_32px_rgba(19,30,61,.16)] outline-none">
            <Popover.Title className="sr-only">{aria["aria-label"] ?? "Hora"}</Popover.Title>
            <Ruedas value={value} onChange={cambiar} />
            <div className="flex items-center justify-between gap-6 border-t border-border pt-3">
              <button type="button" onClick={() => cambiar(ahora())} className="text-[13.5px] font-semibold text-brand-red-ink hover:underline">
                Ahora
              </button>
              <Popover.Close className="h-9 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-brand-red-ink">
                Listo
              </Popover.Close>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** Hora y minuto grandes con ▲▼, editables, más a. m. / p. m. */
function Ruedas({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const base = value || BASE_VACIA
  const partes = partesDeHora(value)
  const minutoRef = React.useRef<HTMLInputElement>(null)
  // Las flechas repiten mientras se mantienen: leen siempre la hora más reciente.
  const ultimo = React.useRef(base)
  React.useLayoutEffect(() => {
    ultimo.current = base
  }, [base])

  return (
    <div className="flex items-center gap-2.5">
      <Numero
        label="Hora"
        valor={partes ? String(partes.hora12) : ""}
        max={12}
        onPaso={(delta) => onChange(sumarMinutos(ultimo.current, delta * 60))}
        onEscrito={(n, completo) => {
          if (n < 1 || n > 12) return
          onChange(conHora12(ultimo.current, n))
          if (completo) minutoRef.current?.focus()
        }}
      />
      <span aria-hidden className="mt-5 text-[28px] font-extrabold">:</span>
      <Numero
        ref={minutoRef}
        label="Minuto"
        valor={partes ? String(partes.minuto).padStart(2, "0") : ""}
        max={59}
        onPaso={(delta) => onChange(sumarMinutos(ultimo.current, delta))}
        onEscrito={(n) => n <= 59 && onChange(conMinuto(ultimo.current, n))}
      />
      <div role="group" aria-label="a. m. o p. m." className="mt-5 flex flex-col gap-1.5">
        {(["am", "pm"] as Periodo[]).map((periodo) => (
          <button
            key={periodo}
            type="button"
            aria-pressed={partes?.periodo === periodo}
            onClick={() => onChange(cambiarPeriodo(ultimo.current, periodo))}
            className="h-8.5 w-15 rounded-md border-[1.5px] border-input text-sm font-semibold hover:bg-bone-2 aria-pressed:border-navy aria-pressed:bg-navy aria-pressed:text-white"
          >
            {periodo === "am" ? "a. m." : "p. m."}
          </button>
        ))}
      </div>
    </div>
  )
}

function Numero({
  ref,
  label,
  valor,
  max,
  onPaso,
  onEscrito,
}: {
  ref?: React.Ref<HTMLInputElement>
  label: string
  valor: string
  max: number
  onPaso: (delta: 1 | -1) => void
  /** `completo`: ya no cabe otra cifra (dos cifras, o una que no puede crecer). */
  onEscrito: (n: number, completo: boolean) => void
}) {
  const [borrador, setBorrador] = React.useState<string | null>(null)

  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="text-[11px] font-semibold tracking-widest text-navy/55 uppercase">{label}</span>
      <Flecha label={`Subir ${label.toLowerCase()}`} onPaso={() => onPaso(1)}>
        <ChevronUpIcon aria-hidden className="size-4" strokeWidth={2.5} />
      </Flecha>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        aria-label={label}
        value={borrador ?? valor}
        placeholder="--"
        onFocus={(event) => event.currentTarget.select()}
        onBlur={() => setBorrador(null)}
        onChange={(event) => {
          const cifras = event.target.value.replace(/\D/g, "").slice(-2)
          setBorrador(cifras)
          if (cifras === "") return
          const n = Number(cifras)
          onEscrito(n, cifras.length === 2 || n * 10 > max)
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
          event.preventDefault()
          setBorrador(null)
          onPaso(event.key === "ArrowUp" ? 1 : -1)
        }}
        className="h-14 w-16 rounded-lg border-[1.5px] border-input text-center text-[28px] font-extrabold tabular-nums outline-none placeholder:text-navy/30 focus-visible:border-navy focus-visible:ring-3 focus-visible:ring-navy/15"
      />
      <Flecha label={`Bajar ${label.toLowerCase()}`} onPaso={() => onPaso(-1)}>
        <ChevronDownIcon aria-hidden className="size-4" strokeWidth={2.5} />
      </Flecha>
    </div>
  )
}

/** Botón que avanza un paso al tocarlo y sigue avanzando mientras se mantiene. */
function Flecha({ label, onPaso, children }: { label: string; onPaso: () => void; children: React.ReactNode }) {
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const parar = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  const repetir = () => {
    onPaso()
    timer.current = setTimeout(repetir, REPETIR_CADA_MS)
  }
  React.useEffect(() => parar, [])

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        onPaso()
        timer.current = setTimeout(repetir, REPETIR_TRAS_MS)
      }}
      onPointerUp={parar}
      onPointerLeave={parar}
      onPointerCancel={parar}
      // Teclado (Enter / Espacio): un paso por pulsación.
      onClick={(event) => event.detail === 0 && onPaso()}
      className="flex h-8 w-11 items-center justify-center rounded-md border-[1.5px] border-input text-navy hover:bg-bone-2 focus-visible:border-navy focus-visible:ring-3 focus-visible:ring-navy/15 focus-visible:outline-none"
    >
      {children}
    </button>
  )
}

export { TimePicker }
