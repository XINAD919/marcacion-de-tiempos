"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "@/lib/utils"

/** Interruptor encendido / apagado. En un formulario envía "on" si está encendido, como un checkbox. */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-navy/25 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-navy/15 data-checked:bg-navy data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-5 rounded-full bg-white transition-transform data-checked:translate-x-5" />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
