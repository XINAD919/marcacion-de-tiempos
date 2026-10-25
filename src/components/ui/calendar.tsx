"use client"

import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { DayPicker } from "react-day-picker"
import { es } from "react-day-picker/locale"
import { cn } from "cn"

const INICIALES = ["D", "L", "M", "M", "J", "V", "S"]
const mesFormat = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric" })

/**
 * Calendario con la marca, sobre react-day-picker sin su hoja de estilos.
 * Semana desde el lunes, hoy con contorno, lo elegido en rojo.
 */
function Calendar({ className, classNames, ...props }: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={es}
      weekStartsOn={1}
      showOutsideDays
      formatters={{
        formatCaption: (month) => {
          const texto = mesFormat.format(month).replace(" de ", " ")
          return `${texto.charAt(0).toUpperCase()}${texto.slice(1)}`
        },
        formatWeekdayName: (day) => INICIALES[day.getDay()]!,
      }}
      className={cn("relative w-fit text-navy", className)}
      classNames={{
        months: "flex gap-6",
        month: "flex flex-col gap-2.5",
        month_caption: "flex h-8 items-center justify-center",
        caption_label: "text-[15px] font-bold",
        nav: "pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-between",
        button_previous:
          "pointer-events-auto flex size-8 items-center justify-center rounded-md border-[1.5px] border-input hover:bg-bone-2 focus-visible:ring-3 focus-visible:ring-navy/15 focus-visible:outline-none disabled:opacity-40",
        button_next:
          "pointer-events-auto flex size-8 items-center justify-center rounded-md border-[1.5px] border-input hover:bg-bone-2 focus-visible:ring-3 focus-visible:ring-navy/15 focus-visible:outline-none disabled:opacity-40",
        month_grid: "border-collapse",
        weekday: "h-7 w-9 text-[11.5px] font-semibold text-navy/55",
        day: "size-9 p-0 text-center text-sm tabular-nums",
        day_button:
          "flex size-9 cursor-pointer items-center justify-center rounded-md outline-none hover:bg-bone-2 focus-visible:ring-3 focus-visible:ring-navy/25",
        today: "[&>button]:font-bold [&>button]:shadow-[inset_0_0_0_1.5px_var(--color-navy)]",
        selected: "[&>button]:bg-primary [&>button]:font-bold [&>button]:text-primary-foreground [&>button]:hover:bg-brand-red-ink",
        range_start: "rounded-l-md bg-bone-2",
        range_end: "rounded-r-md bg-bone-2",
        range_middle:
          "bg-bone-2 [&>button]:rounded-none [&>button]:bg-transparent! [&>button]:font-normal! [&>button]:text-navy! [&>button]:hover:bg-navy/8!",
        outside: "text-navy/30 [&>button]:shadow-none!",
        disabled: "opacity-40 [&>button]:cursor-default",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: chevronClass }) =>
          orientation === "left" ? (
            <ChevronLeftIcon aria-hidden className={cn("size-4", chevronClass)} />
          ) : (
            <ChevronRightIcon aria-hidden className={cn("size-4", chevronClass)} />
          ),
      }}
      {...props}
    />
  )
}

export { Calendar }
