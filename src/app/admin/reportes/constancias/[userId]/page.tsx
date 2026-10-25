import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { constanciaExportHref, CONSTANCIAS_PATH } from "@/lib/reportes/constancia";
import { formatDayLong, toDayParam } from "@/lib/reportes/dates";
import { msToHours, progressPercent } from "@/lib/reportes/progress";
import { getConstancia } from "@/lib/server/constanciaService";
import { TIPO_USUARIO_LABEL, isTipoUsuario, tieneMetaDeHoras } from "@/lib/usuarios/tipoUsuario";
import { formatCedula } from "@/lib/usuarios/userInput";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Constancia de horas" };

const hoursFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const hours = (ms: number) => hoursFormat.format(msToHours(ms, 2));

function fechaLarga(date: Date): string {
  return `${formatDayLong(date)} de ${date.getFullYear()}`;
}

export default async function ConstanciaPage({ params, searchParams }: PageProps<"/admin/reportes/constancias/[userId]">) {
  const { userId } = await params;
  const now = new Date();
  const data = await getConstancia(userId, await searchParams, now);
  if (!data) notFound();

  const { user, periodo, dias, periodoMs, totalMs } = data;
  const natural = !tieneMetaDeHoras(user.tipo);
  const percent = natural ? null : progressPercent(totalMs, user.horasRequeridas);
  const tipoLabel = isTipoUsuario(user.tipo) ? TIPO_USUARIO_LABEL[user.tipo] : user.tipo;

  const datos: [string, string][] = [
    ["Nombre", user.nombre],
    ["Cédula", formatCedula(user.cedula)],
    ["Tipo", tipoLabel],
    ["Institución", user.institucion ?? "—"],
    ["Sede", user.sede ?? "—"],
    ["Fecha de inicio", user.fechaInicio ? fechaLarga(user.fechaInicio) : "—"],
    ...(natural ? [] : [["Horas requeridas", `${user.horasRequeridas} h`] as [string, string]]),
  ];

  return (
    <div className="flex flex-col gap-6 px-8 py-6 print:gap-5 print:p-0">
      <form method="get" className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy">
          Desde
          <input type="date" name="desde" defaultValue={toDayParam(periodo.desde)} className="h-9 rounded-md border-[1.5px] border-input bg-white px-3 text-sm font-normal tabular-nums" />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy">
          Hasta
          <input type="date" name="hasta" defaultValue={toDayParam(periodo.hasta)} className="h-9 rounded-md border-[1.5px] border-input bg-white px-3 text-sm font-normal tabular-nums" />
        </label>
        <button type="submit" className={buttonVariants({ variant: "outline" })}>Actualizar período</button>
        <div className="ml-auto flex gap-2.5">
          <Link href={CONSTANCIAS_PATH} className={buttonVariants({ variant: "outline" })}>Volver</Link>
          <a href={constanciaExportHref(user.id, periodo)} className={buttonVariants({ variant: "success" })}>Exportar a Excel</a>
          <PrintButton />
        </div>
      </form>

      <article className="flex flex-col gap-6 rounded-xl border border-border bg-white px-10 py-9 print:rounded-none print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-6 border-b border-navy/15 pb-5">
          <div className="flex items-center gap-3">
            <span className="flex size-14 items-center justify-center rounded-lg border-[1.5px] border-dashed border-navy/30 font-mono text-[10px] tracking-[0.14em] text-navy/55">
              LOGO
            </span>
            <span className="text-lg font-bold tracking-[-0.02em] text-navy">Fundación</span>
          </div>
          <div className="text-right">
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-navy">
              {natural ? "Constancia de horas de voluntariado" : "Constancia de horas de práctica"}
            </h1>
            <p className="mt-1 text-sm text-navy/70 tabular-nums">
              Período: {fechaLarga(periodo.desde)} al {fechaLarga(periodo.hasta)}
            </p>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          {datos.map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <dt className="text-[11.5px] font-semibold tracking-[0.08em] text-navy/55 uppercase">{label}</dt>
              <dd className="font-semibold text-navy tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <section aria-label="Resumen" className="grid grid-cols-3 gap-4">
          <Figure label="Horas en el período" value={`${hours(periodoMs)} h`} />
          <Figure label="Horas acumuladas totales" value={`${hours(totalMs)} h`} />
          {!natural && percent !== null && (
            <Figure label="Avance" value={`${hours(totalMs)} / ${user.horasRequeridas}`} note={`${percent} %`} />
          )}
        </section>

        {dias.length === 0 ? (
          <p className="rounded-lg border border-border px-6 py-8 text-center text-sm text-navy/70">No hay marcaciones en este período.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead><TableHead>Tramos</TableHead>
                <TableHead className="text-right">Jornada (h)</TableHead><TableHead>Observación</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dias.map((dia) => (
                <TableRow key={dia.fecha}>
                  <TableCell className="tabular-nums">{dia.fecha}</TableCell>
                  <TableCell className="tabular-nums">
                    {dia.tramos.map((tramo) => <span key={tramo.clave} className="block">{tramo.texto}</span>)}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-navy tabular-nums">{hours(dia.jornadaMs)}</TableCell>
                  <TableCell className="text-brand-amber-ink">{dia.manual ? "Registrada por coordinación" : ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <footer className="mt-6 flex items-end justify-between gap-8 text-sm text-navy/70">
          <p className="tabular-nums">Emitida el {fechaLarga(now)}</p>
          <div className="w-64 border-t border-navy pt-1.5 text-center font-semibold text-navy">Coordinación</div>
        </footer>
      </article>
    </div>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border border-border px-4 py-3">
      <p className="text-[11.5px] font-semibold tracking-[0.08em] text-navy/55 uppercase">{label}</p>
      <p className="mt-1 text-[26px] font-extrabold text-navy tabular-nums">
        {value}
        {note && <span className="ml-2 text-base font-semibold text-navy/70">{note}</span>}
      </p>
    </div>
  );
}
