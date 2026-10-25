"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { type Destinatario, iniciarEnvioAction, listarPendientesAction } from "./actions";

const numero = new Intl.NumberFormat("es-CO");

export interface SinCorreo {
  id: string;
  nombre: string;
}

type Lista = { estado: "cargando" } | { estado: "error"; message: string } | { estado: "lista"; destinatarios: Destinatario[] };

export function EnviarDialog({
  pendientes,
  porHora,
  duracion,
  sinCorreo,
}: {
  pendientes: number;
  porHora: number;
  /** «unas 2 horas», ya redactado. */
  duracion: string;
  sinCorreo: SinCorreo[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [lista, setLista] = useState<Lista>({ estado: "cargando" });

  // El detalle se pide al abrir: con miles de practicantes no conviene traerlo en cada carga del listado.
  function abrir(next: boolean) {
    setOpen(next);
    if (!next) return;
    setLista({ estado: "cargando" });
    void listarPendientesAction().then((result) =>
      setLista(result.ok ? { estado: "lista", destinatarios: result.destinatarios } : { estado: "error", message: result.message })
    );
  }

  function empezar() {
    startTransition(async () => {
      const result = await iniciarEnvioAction();
      notificar(result, "Envío de carnets iniciado");
      if (result.ok || result.envioId) {
        setOpen(false);
        router.push("/admin/usuarios/carnets");
      }
    });
  }

  const total = lista.estado === "lista" ? lista.destinatarios.length : pendientes;

  return (
    <Dialog open={open} onOpenChange={abrir}>
      <DialogTrigger render={<Button variant="outline" />}>
        Enviar carnets pendientes ({numero.format(pendientes)})
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Enviar carnets pendientes</DialogTitle>
          <DialogDescription className="tabular-nums">
            {total === 1 ? "Se enviará 1 carnet virtual por correo." : `Se enviarán ${numero.format(total)} carnets virtuales por correo.`}
          </DialogDescription>
        </DialogHeader>

        <section aria-labelledby="destinatarios-titulo" className="flex flex-col gap-2">
          <h3 id="destinatarios-titulo" className="flex items-baseline justify-between text-[13px] font-semibold text-navy">
            Destinatarios
            <span className="font-normal text-muted-foreground tabular-nums">{numero.format(total)}</span>
          </h3>
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
            {lista.estado === "cargando" && <p className="px-3.5 py-3 text-sm text-muted-foreground">Cargando la lista…</p>}
            {lista.estado === "error" && <p className="px-3.5 py-3 text-sm text-brand-red-ink">{lista.message}</p>}
            {lista.estado === "lista" && (
              <ul aria-label="Destinatarios">
                {lista.destinatarios.map((user) => (
                  <li key={user.id} className="flex items-center justify-between gap-4 px-3.5 py-2.25 text-sm even:bg-row-alt">
                    <span className="min-w-0 truncate font-medium text-navy">{user.nombre}</span>
                    <span className="min-w-0 truncate text-muted-foreground">{user.email}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <p className="rounded-lg bg-bone-2 px-3.5 py-3 text-[13px] leading-normal text-navy/75 tabular-nums">
          <span className="font-semibold text-navy">Límite: {numero.format(porHora)} carnets por hora.</span> A ese ritmo
          tardaría {duracion}; puedes pausarlo cuando quieras. El límite se cambia en{" "}
          <Link href="/admin/configuracion" className="font-semibold text-brand-red-ink hover:underline">
            Configuración
          </Link>
          .
        </p>

        {sinCorreo.length > 0 && (
          <div className="flex flex-col gap-2 text-sm text-navy">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-semibold tabular-nums">
                {sinCorreo.length === 1
                  ? "1 persona activa no tiene correo y no lo recibirá"
                  : `${numero.format(sinCorreo.length)} personas activas no tienen correo y no lo recibirán`}
              </span>
              <Link href="/admin/usuarios?estado=sin-correo" onClick={() => setOpen(false)} className="flex-none font-semibold text-brand-red-ink hover:underline">
                Ver en la lista
              </Link>
            </p>
            <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto">
              {sinCorreo.map((user) => (
                <li key={user.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{user.nombre}</span>
                  <Link href={`/admin/usuarios/${user.id}/editar`} className="flex-none font-semibold text-brand-red-ink hover:underline">
                    Editar<span className="sr-only"> a {user.nombre}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
          <Button type="button" onClick={empezar} disabled={pending || total === 0}>
            {pending ? "Iniciando…" : "Empezar envío"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
