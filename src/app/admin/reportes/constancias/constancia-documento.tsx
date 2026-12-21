import Image from "next/image";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDayLong } from "@/lib/reportes/dates";
import { msToHours, progressPercent } from "@/lib/reportes/progress";
import type { Constancia } from "@/lib/server/constanciaService";
import { TIPO_USUARIO_LABEL, isTipoUsuario, tieneMetaDeHoras } from "@/lib/usuarios/tipoUsuario";
import { formatCedula } from "@/lib/usuarios/userInput";

const hoursFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const hours = (ms: number) => hoursFormat.format(msToHours(ms, 2));

function fechaLarga(date: Date): string {
  return `${formatDayLong(date)} de ${date.getFullYear()}`;
}

/** El documento que se imprime: lo comparten la constancia individual y el lote. */
export function ConstanciaDocumento({
  constancia, emitida, titulo: Titulo = "h1", className = "",
}: { constancia: Constancia; emitida: Date; titulo?: "h1" | "h2"; className?: string }) {
  const { user, periodo, dias, periodoMs, previasMs, totalMs } = constancia;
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
    <article className={`flex flex-col gap-6 rounded-xl border border-border bg-white px-10 py-9 print:rounded-none print:border-0 print:p-0 ${className}`}>
      <header className="flex items-start justify-between gap-6 border-b border-navy/15 pb-5">
        <div className="flex items-center gap-3">
          {/* Eager: en el lote, una imagen diferida fuera de pantalla no alcanza a cargar antes de imprimir. */}
          <Image
            src="/logo-banco-alimentos.png"
            alt="Banco de Alimentos Bogotá"
            width={56}
            height={56}
            loading="eager"
            className="size-14 rounded-lg object-cover"
          />
          <span className="text-[13px] leading-[1.4] font-bold tracking-[0.2em] text-navy">
            BANCO DE
            <br />
            ALIMENTOS
          </span>
        </div>
        <div className="text-right">
          <Titulo className="text-2xl font-bold tracking-[-0.02em] text-navy">
            {natural ? "Constancia de horas de voluntariado" : "Constancia de horas de práctica"}
          </Titulo>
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
        <Figure
          label="Horas acumuladas totales"
          value={`${hours(totalMs)} h`}
          detail={previasMs > 0 ? `Incluye ${hours(previasMs)} h registradas antes del sistema` : undefined}
        />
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
              <TableRow key={dia.fecha} className="break-inside-avoid">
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

      <footer className="mt-6 flex break-inside-avoid items-end justify-between gap-8 text-sm text-navy/70">
        <p className="tabular-nums">Emitida el {fechaLarga(emitida)}</p>
        <div className="w-64 border-t border-navy pt-1.5 text-center font-semibold text-navy">Coordinación</div>
      </footer>
    </article>
  );
}

function Figure({ label, value, note, detail }: { label: string; value: string; note?: string; detail?: string }) {
  return (
    <div className="rounded-lg border border-border px-4 py-3">
      <p className="text-[11.5px] font-semibold tracking-[0.08em] text-navy/55 uppercase">{label}</p>
      <p className="mt-1 text-[26px] font-extrabold text-navy tabular-nums">
        {value}
        {note && <span className="ml-2 text-base font-semibold text-navy/70">{note}</span>}
      </p>
      {detail && <p className="mt-0.5 text-[12.5px] text-navy/70 tabular-nums">{detail}</p>}
    </div>
  );
}
