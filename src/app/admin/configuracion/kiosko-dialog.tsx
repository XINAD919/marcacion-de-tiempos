"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, type SelectOption } from "@/components/ui/select";
import { nombreKiosko } from "@/lib/kioskos";
import { DialogField, triggerRender, useCatalogoForm } from "../instituciones-y-sedes/catalogo-ui";
import { guardarKioskoAction } from "./actions";

// El desplegable no admite un valor vacío como opción: «Sin sede» usa este y
// se envía vacío.
const SIN_SEDE = "sin-sede";

export interface KioskoDialogProps {
  kiosko: { id: number; ip: string; numero: number | null; sedeId: number | null };
  /** Sedes activas, más la actual del kiosko si está inactiva. */
  sedes: SelectOption[];
}

export function KioskoDialog({ kiosko, sedes }: KioskoDialogProps) {
  const [open, setOpen] = useState(false);
  const sedeGuardada = kiosko.sedeId === null ? SIN_SEDE : String(kiosko.sedeId);
  const [sede, setSede] = useState(sedeGuardada);
  const { onSubmit, pending, errors, reset } = useCatalogoForm(
    (formData) => {
      formData.set("sedeId", sede === SIN_SEDE ? "" : sede);
      return guardarKioskoAction(formData);
    },
    () => setOpen(false),
    "Kiosko guardado."
  );
  const registrado = kiosko.numero !== null;
  const invalid = (field: string, id: string) =>
    errors[field] ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Cada apertura parte de lo guardado.
        if (next) setSede(sedeGuardada);
        else reset();
      }}
    >
      <DialogTrigger render={triggerRender("enlace")}>
        {registrado ? "Editar" : "Registrar"}
        <span className="sr-only"> {registrado ? nombreKiosko(kiosko.numero) : `kiosko ${kiosko.ip}`}</span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{registrado ? `Editar ${nombreKiosko(kiosko.numero)}` : "Registrar kiosko"}</DialogTitle>
          <DialogDescription>
            Equipo con IP <span className="font-semibold text-navy tabular-nums">{kiosko.ip}</span>. El número y la
            sede salen en su pantalla de marcación.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <input type="hidden" name="id" value={kiosko.id} />
          <DialogField id="kiosko-numero" label="Número" hint="Entre 1 y 999, sin repetir." error={errors.numero}>
            <Input
              id="kiosko-numero"
              name="numero"
              inputMode="numeric"
              autoComplete="off"
              defaultValue={kiosko.numero ?? ""}
              className="tabular-nums"
              {...invalid("numero", "kiosko-numero")}
            />
          </DialogField>
          <DialogField id="kiosko-sede" label="Sede" hint="Opcional." error={errors.sedeId}>
            <Select
              id="kiosko-sede"
              value={sede}
              onValueChange={(value) => setSede(value ?? SIN_SEDE)}
              options={[{ value: SIN_SEDE, label: "Sin sede" }, ...sedes]}
              invalid={Boolean(errors.sedeId)}
              aria-describedby={errors.sedeId ? "kiosko-sede-error" : undefined}
            />
          </DialogField>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
