"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { InstitucionCombobox } from "@/components/admin/institucion-combobox";
import { PageHeader } from "@/components/admin/page-header";
import { SegmentedControl } from "@/components/admin/segmented-control";
import { UnitInput } from "@/components/admin/unit-input";
import { Button, buttonVariants } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TimePicker } from "@/components/ui/time-picker";
import { notificar } from "@/lib/client/avisos";
import type { InstitucionOpcion } from "@/lib/catalogo/institucion";
import { opcionesVisibles } from "@/lib/catalogo/nombres";
import type { SedeOpcion } from "@/lib/catalogo/sede";
import { precargar } from "@/lib/usuarios/precarga";
import { TIPOS_USUARIO, TIPO_USUARIO_LABEL, type TipoUsuario, isTipoUsuario } from "@/lib/usuarios/tipoUsuario";
import { estimateEndDate, parseIsoDate, type UsuarioField } from "@/lib/usuarios/userInput";
import { type UsuarioFormState, guardarUsuario } from "./actions";
import { type CarnetInfo, CarnetCard } from "./carnet-card";

export interface UsuarioFormDefaults {
  tipo: TipoUsuario;
  nombre: string;
  cedula: string;
  email: string;
  institucionId: string;
  sedeId: string;
  horasRequeridas: string;
  fechaInicio: string;
  horaInicio: string;
  horaFin: string;
  activo: "true" | "false";
  /** "on" si tiene horas de antes de la app (lo que envía el interruptor). */
  tieneHorasPrevias: "on" | "";
  horasPrevias: string;
}

interface UsuarioFormProps {
  /** Si viene, se edita ese usuario; si no, se crea uno nuevo. */
  userId?: string;
  defaults: UsuarioFormDefaults;
  fotos: number;
  /** Solo al editar: estado del carnet virtual. */
  carnet?: CarnetInfo;
  instituciones: InstitucionOpcion[];
  sedes: SedeOpcion[];
  /** Solo al editar: cuándo se cambiaron por última vez las horas previas (ya escrito) y quién. */
  previasEditadas?: { fecha: string; por: string | null } | null;
}

const longDate = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric" });

function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.75">
      <label htmlFor={id} className="text-[13px] font-semibold text-navy">
        {label}
        {required && (
          <span aria-hidden className="text-brand-red-ink">
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-[12.5px] leading-[1.45] text-brand-red-ink">
          {error}
        </p>
      ) : (
        hint && <p className="text-[12.5px] leading-[1.45] text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-white p-6">
      <h2 className="mb-4.5 text-[17px] font-bold text-navy">{title}</h2>
      {children}
    </section>
  );
}

export function UsuarioForm({ userId, defaults, fotos, carnet, instituciones, sedes, previasEditadas }: UsuarioFormProps) {
  const [state, action, pending] = useActionState<UsuarioFormState, FormData>(guardarUsuario, {
    status: "idle",
  });
  const router = useRouter();

  useEffect(() => {
    if (state.status === "saved") {
      notificar({ ok: true }, "Usuario guardado");
      router.push(state.redirectTo);
    } else if (state.status === "invalid") notificar({ ok: false, errors: state.errors }, "");
    else if (state.status === "error") notificar({ ok: false, message: state.message }, "");
  }, [state, router]);

  const values: Record<string, string> = state.status === "idle" ? { ...defaults } : state.values;
  const errors = state.status === "invalid" ? state.errors : {};
  const errorCount = Object.keys(errors).length;

  // Lo necesario para la fecha estimada de fin, que se recalcula al escribir.
  const [plan, setPlan] = useState({
    fechaInicio: values.fechaInicio,
    horasRequeridas: values.horasRequeridas,
    horaInicio: values.horaInicio,
    horaFin: values.horaFin,
  });
  const [tipo, setTipo] = useState<TipoUsuario>(isTipoUsuario(values.tipo) ? values.tipo : "practicante");
  const esNatural = tipo === "natural";
  const [tienePrevias, setTienePrevias] = useState(values.tieneHorasPrevias === "on");

  const formRef = useRef<HTMLFormElement>(null);
  // Último valor que propuso el catálogo, para no pisar lo escrito a mano.
  const propuesto = useRef<{ horas: string | null; horaInicio: string | null; horaFin: string | null }>({
    horas: null,
    horaInicio: null,
    horaFin: null,
  });
  const institucionActual = Number(values.institucionId) || null;
  const sedeActual = Number(values.sedeId) || null;
  const sedeOptions = opcionesVisibles(sedes, sedeActual).map((sede) => ({
    value: String(sede.id),
    label: sede.nombre,
    meta: sede.activa ? undefined : "inactiva",
  }));

  /**
   * Solo las horas requeridas se leen del DOM: fecha y horario son controlados,
   * y su campo oculto puede ir un render atrás (los eventos de los selectores
   * suben hasta el onChange del formulario).
   */
  function leerHoras(form: HTMLFormElement) {
    const horasRequeridas = String(new FormData(form).get("horasRequeridas") ?? "");
    setPlan((actual) => (actual.horasRequeridas === horasRequeridas ? actual : { ...actual, horasRequeridas }));
  }

  /** Lo que queda en un campo tras la propuesta del catálogo, y lo recuerda. */
  function propuesta(key: "horas" | "horaInicio" | "horaFin", actual: string, valor: string | null): string {
    const next = precargar(actual, propuesto.current[key], valor);
    if (next !== actual) propuesto.current[key] = next;
    return next;
  }

  function aplicarInstitucion(institucion: InstitucionOpcion | null) {
    if (!institucion || !formRef.current) return;
    // Horas requeridas sigue siendo un campo no controlado: se escribe en el DOM.
    const input = formRef.current.elements.namedItem("horasRequeridas");
    if (input instanceof HTMLInputElement) {
      input.value = propuesta("horas", input.value, institucion.horasExigidas > 0 ? String(institucion.horasExigidas) : null);
    }
    leerHoras(formRef.current);
  }

  function aplicarSede(sede: SedeOpcion | null) {
    if (!sede) return;
    const horaInicio = propuesta("horaInicio", plan.horaInicio, sede.horaApertura);
    const horaFin = propuesta("horaFin", plan.horaFin, sede.horaCierre);
    setPlan((actual) => ({ ...actual, horaInicio, horaFin }));
  }

  const setHora = (campo: "horaInicio" | "horaFin") => (value: string) => setPlan((actual) => ({ ...actual, [campo]: value }));

  const fecha = parseIsoDate(plan.fechaInicio);
  const estimate = fecha
    ? estimateEndDate(fecha, Number(plan.horasRequeridas), plan.horaInicio || null, plan.horaFin || null)
    : null;

  const invalid = (field: UsuarioField) =>
    errors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {};

  return (
    <form
      action={action}
      noValidate
      ref={formRef}
      onChange={(event) => {
        const nextTipo = new FormData(event.currentTarget).get("tipo");
        if (isTipoUsuario(nextTipo)) setTipo(nextTipo);
        leerHoras(event.currentTarget);
      }}
      className="flex min-h-full flex-col"
    >
      {userId && <input type="hidden" name="userId" value={userId} />}

      <PageHeader
        title={userId ? "Editar usuario" : "Crear usuario"}
        description={
          <>
            <Link href="/admin/usuarios" className="font-semibold text-brand-red-ink hover:underline">
              ‹ Usuarios
            </Link>
            {" · "}Los campos con <span className="text-brand-red-ink">*</span> son obligatorios.
          </>
        }
      />

      <div className="grid flex-1 grid-cols-[minmax(0,1fr)_minmax(280px,340px)] items-start gap-6 px-8 py-6">
        <div className="flex flex-col gap-4.5">
          <Card title="Tipo de usuario">
            <SegmentedControl
              name="tipo"
              label="Tipo de usuario"
              defaultValue={tipo}
              options={TIPOS_USUARIO.map((value) => ({ value, label: TIPO_USUARIO_LABEL[value] }))}
            />
            {errors.tipo ? (
              <p id="tipo-error" className="mt-3 text-[12.5px] leading-[1.45] text-brand-red-ink">
                {errors.tipo}
              </p>
            ) : (
              <p className="mt-3 text-[13px] leading-normal text-muted-foreground">
                {esNatural
                  ? "Voluntario sin práctica formal: suma horas, pero sin meta ni institución."
                  : "Practicante con convenio: tiene horas requeridas y fecha estimada de fin."}
              </p>
            )}
          </Card>

          <Card title="Datos personales">
            <div className="grid grid-cols-2 gap-x-5 gap-y-4.5">
              <div className="col-span-2">
                <Field id="nombre" label="Nombre completo" required error={errors.nombre}>
                  <Input id="nombre" name="nombre" defaultValue={values.nombre} autoComplete="off" {...invalid("nombre")} />
                </Field>
              </div>
              <Field
                id="cedula"
                label="Cédula / documento"
                required
                error={
                  errors.cedula && (
                    <>
                      {errors.cedula}{" "}
                      {state.status === "invalid" && state.duplicate && (
                        <Link
                          href={`/admin/usuarios/${state.duplicate.id}/editar`}
                          className="font-semibold underline"
                        >
                          Ver usuario
                        </Link>
                      )}
                    </>
                  )
                }
              >
                <Input
                  id="cedula"
                  name="cedula"
                  inputMode="numeric"
                  defaultValue={values.cedula}
                  className="tabular-nums"
                  {...invalid("cedula")}
                />
              </Field>
              <Field id="email" label="Correo" hint="Opcional." error={errors.email}>
                <Input id="email" name="email" type="email" defaultValue={values.email} {...invalid("email")} />
              </Field>
            </div>
          </Card>

          {!esNatural && (
            <Card title="Práctica">
              <div className="grid grid-cols-2 gap-x-5 gap-y-4.5">
                <Field id="institucionId" label="Institución" required error={errors.institucionId}>
                  <InstitucionCombobox
                    id="institucionId"
                    name="institucionId"
                    instituciones={instituciones}
                    defaultValue={institucionActual}
                    invalid={Boolean(errors.institucionId)}
                    onValueChange={aplicarInstitucion}
                  />
                </Field>
                <Field
                  id="sedeId"
                  label="Sede"
                  required
                  error={errors.sedeId}
                  hint={
                    <>
                      ¿No está en la lista?{" "}
                      <Link
                        href="/admin/instituciones-y-sedes"
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-brand-red-ink hover:underline"
                      >
                        Agrégala en Instituciones y sedes
                      </Link>{" "}
                      (se abre en otra pestaña).
                    </>
                  }
                >
                  <Select
                    id="sedeId"
                    name="sedeId"
                    placeholder="Elige una sede"
                    defaultValue={values.sedeId}
                    options={sedeOptions}
                    onValueChange={(value) => aplicarSede(sedes.find((sede) => String(sede.id) === value) ?? null)}
                    invalid={Boolean(errors.sedeId)}
                    aria-describedby={errors.sedeId ? "sedeId-error" : undefined}
                  />
                </Field>
                <Field
                  id="horasRequeridas"
                  label="Horas requeridas"
                  required
                  hint="Se proponen las de la institución; las define el convenio."
                  error={errors.horasRequeridas}
                >
                  <Input
                    id="horasRequeridas"
                    name="horasRequeridas"
                    inputMode="numeric"
                    defaultValue={values.horasRequeridas}
                    className="tabular-nums"
                    {...invalid("horasRequeridas")}
                  />
                </Field>
                <Field
                  id="horaInicio"
                  label="Horario asignado (lunes a viernes)"
                  hint="Se propone el de la sede. Sirve para marcar llegadas tarde."
                  error={errors.horaInicio ?? errors.horaFin}
                >
                  <div className="flex items-center gap-2">
                    <TimePicker
                      id="horaInicio"
                      name="horaInicio"
                      aria-label="Hora de inicio"
                      value={plan.horaInicio}
                      onValueChange={setHora("horaInicio")}
                      invalid={Boolean(errors.horaInicio)}
                      aria-describedby={errors.horaInicio ? "horaInicio-error" : undefined}
                    />
                    <span aria-hidden className="text-navy/60">
                      –
                    </span>
                    <TimePicker
                      id="horaFin"
                      name="horaFin"
                      aria-label="Hora de fin"
                      value={plan.horaFin}
                      onValueChange={setHora("horaFin")}
                      invalid={Boolean(errors.horaFin)}
                      aria-describedby={errors.horaFin ? "horaInicio-error" : undefined}
                    />
                  </div>
                </Field>
                <Field id="fechaInicio" label="Fecha de inicio" required error={errors.fechaInicio}>
                  <DatePicker
                    id="fechaInicio"
                    name="fechaInicio"
                    value={plan.fechaInicio}
                    onValueChange={(value) => setPlan((actual) => ({ ...actual, fechaInicio: value }))}
                    invalid={Boolean(errors.fechaInicio)}
                    aria-describedby={errors.fechaInicio ? "fechaInicio-error" : undefined}
                  />
                </Field>
                <Field id="fechaFin" label="Fecha estimada de fin" hint="Días hábiles al ritmo del horario; no descuenta festivos.">
                  <p
                    id="fechaFin"
                    aria-live="polite"
                    className="flex h-11 items-center rounded-lg border-[1.5px] border-input bg-bone-2 px-3.5 text-[14.5px] text-navy tabular-nums"
                  >
                    {estimate ? longDate.format(estimate) : <span className="text-navy/55">Completa horas, horario y fecha</span>}
                  </p>
                </Field>
              </div>
            </Card>
          )}

          {esNatural && (
            <Card title="Horario">
              <div className="grid grid-cols-2 gap-x-5 gap-y-4.5">
                <Field id="horaInicio" label="Hora de llegada" required error={errors.horaInicio}>
                  <TimePicker
                    id="horaInicio"
                    name="horaInicio"
                    aria-label="Hora de llegada"
                    value={plan.horaInicio}
                    onValueChange={setHora("horaInicio")}
                    invalid={Boolean(errors.horaInicio)}
                    aria-describedby={errors.horaInicio ? "horaInicio-error" : undefined}
                  />
                </Field>
                <Field
                  id="horaFin"
                  label="Hora de salida"
                  required
                  hint="Sirve para marcar llegadas tarde con la tolerancia de voluntarios."
                  error={errors.horaFin}
                >
                  <TimePicker
                    id="horaFin"
                    name="horaFin"
                    aria-label="Hora de salida"
                    value={plan.horaFin}
                    onValueChange={setHora("horaFin")}
                    invalid={Boolean(errors.horaFin)}
                    aria-describedby={errors.horaFin ? "horaFin-error" : undefined}
                  />
                </Field>
              </div>
            </Card>
          )}

          <Card title="Horas antes de la app">
            {/* El valor viaja en un campo oculto propio: el reset del formulario tras la acción
                apagaría el checkbox interno del interruptor aunque en pantalla siga encendido. */}
            <input type="hidden" name="tieneHorasPrevias" value={tienePrevias ? "on" : ""} />
            <label className="flex cursor-pointer items-start gap-3.5">
              <Switch
                checked={tienePrevias}
                onCheckedChange={setTienePrevias}
                aria-describedby="tieneHorasPrevias-hint"
                className="mt-0.5"
              />
              <span className="flex flex-col gap-1">
                <span className="text-[13.5px] font-semibold text-navy">Tiene horas registradas antes de la app</span>
                <span id="tieneHorasPrevias-hint" className="text-[13px] leading-normal text-muted-foreground">
                  Las que llevaban en papel. Se suman a las horas acumuladas, pero no tienen fecha: no salen en
                  ninguna jornada ni período.
                </span>
              </span>
            </label>
            {tienePrevias && (
              <div className="mt-4.5 grid grid-cols-2 gap-x-5">
                <Field
                  id="horasPrevias"
                  label="Horas previas"
                  required
                  hint="Por ejemplo 126, 126,5 o 126:30."
                  error={errors.horasPrevias}
                >
                  <UnitInput
                    id="horasPrevias"
                    name="horasPrevias"
                    unit="horas"
                    defaultValue={values.horasPrevias}
                    autoComplete="off"
                    {...invalid("horasPrevias")}
                  />
                </Field>
              </div>
            )}
            {previasEditadas && (
              <p className="mt-3.5 text-[12.5px] leading-[1.45] text-muted-foreground">
                Última modificación: {previasEditadas.fecha}
                {previasEditadas.por ? `, por ${previasEditadas.por}` : ""}.
              </p>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4.5">
          <Card title="Rostro">
            <div className="flex items-center gap-4">
              <span
                className={
                  fotos > 0
                    ? "flex h-20 w-16 flex-none items-center justify-center rounded-lg bg-[#e3f1e9] text-center text-[11px] font-semibold text-brand-green-ink"
                    : "flex h-20 w-16 flex-none items-center justify-center rounded-lg bg-[#fbeedd] text-center text-[11px] font-semibold text-brand-amber-ink"
                }
              >
                {fotos > 0 ? `${fotos} FOTOS` : "SIN FOTOS"}
              </span>
              <p className="text-[13.5px] leading-normal text-muted-foreground">
                {fotos > 0
                  ? "Ya puede marcar en el kiosko. Puedes repetir el enrolamiento si cambió mucho su apariencia."
                  : "Sin rostro no podrá marcar en el kiosko."}
              </p>
            </div>
            {userId && (
              <Link
                href={`/admin/enrolar/${userId}`}
                className="mt-4 inline-block text-sm font-semibold text-brand-red-ink hover:underline"
              >
                {fotos > 0 ? "Repetir enrolamiento" : "Enrolar rostro"}
              </Link>
            )}
          </Card>

          {userId && carnet && (
            <Card title="Carnet virtual">
              <CarnetCard
                userId={userId}
                email={defaults.email || null}
                activo={defaults.activo === "true"}
                carnet={carnet}
              />
            </Card>
          )}

          <Card title="Estado">
            <SegmentedControl
              name="activo"
              label="Estado"
              defaultValue={values.activo}
              options={[
                { value: "true", label: "Activo" },
                { value: "false", label: "Inactivo" },
              ]}
            />
            <p className="mt-3 text-[13px] leading-normal text-muted-foreground">
              Los inactivos conservan su historial y dejan de marcar.
            </p>
          </Card>
        </div>
      </div>

      <footer className="sticky bottom-0 flex items-center justify-end gap-2.5 border-t border-border bg-white px-8 py-4">
        <p role="status" className="mr-auto text-[13.5px] font-medium text-brand-red-ink">
          {errorCount > 0 &&
            `Corrige ${errorCount} ${errorCount === 1 ? "campo" : "campos"} para poder guardar`}
        </p>
        <Link href="/admin/usuarios" className={buttonVariants({ variant: "outline" })}>
          Cancelar
        </Link>
        <Button type="submit" name="intent" value="guardar" variant="outline" disabled={pending || state.status === "saved"}>
          Guardar
        </Button>
        <Button type="submit" name="intent" value="enrolar" disabled={pending || state.status === "saved"}>
          {pending ? "Guardando…" : "Guardar y enrolar rostro"}
        </Button>
      </footer>
    </form>
  );
}
