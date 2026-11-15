"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { notificar } from "@/lib/client/avisos";
import { nombreKiosko } from "@/lib/kioskos";
import { triggerRender } from "../instituciones-y-sedes/catalogo-ui";
import { darDeBajaKioskoAction } from "./actions";

/** Confirma antes de dar de baja un kiosko que ya no existe. */
export function DarDeBajaDialog({
  kiosko,
}: {
  kiosko: { id: number; ip: string; numero: number | null; enLinea: boolean };
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const nombre = kiosko.numero === null ? `el kiosko sin registrar ${kiosko.ip}` : nombreKiosko(kiosko.numero);

  function confirmar() {
    const formData = new FormData();
    formData.set("id", String(kiosko.id));
    startTransition(async () => {
      const result = await darDeBajaKioskoAction(formData);
      notificar(result, "Kiosko dado de baja.");
      if (result.ok) setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={triggerRender("enlace")}>
        Dar de baja
        <span className="sr-only"> {kiosko.numero === null ? `kiosko ${kiosko.ip}` : nombreKiosko(kiosko.numero)}</span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>¿Dar de baja {nombre}?</DialogTitle>
          <DialogDescription>
            Deja de contar y su número queda libre. Si este equipo vuelve a abrir la marcación, aparecerá como kiosko
            sin registrar.
          </DialogDescription>
        </DialogHeader>
        {kiosko.enLinea && (
          // Su próximo aviso (cada minuto) lo traería de vuelta como «sin registrar».
          <p role="status" className="rounded-md border border-brand-amber bg-brand-amber/15 px-3 py-2 text-[13.5px] leading-normal text-brand-amber-ink">
            Este kiosko está en línea ahora. Ciérralo o apágalo antes: si sigue abierto, en un minuto volverá a
            aparecer como kiosko sin registrar.
          </p>
        )}
        <p className="text-[13.5px] leading-normal text-navy/75">
          Sus marcaciones no se borran. Equipo con IP{" "}
          <span className="font-semibold text-navy tabular-nums">{kiosko.ip}</span>.
        </p>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
          <Button type="button" disabled={pending} onClick={confirmar}>
            {pending ? "Dando de baja…" : "Dar de baja"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
