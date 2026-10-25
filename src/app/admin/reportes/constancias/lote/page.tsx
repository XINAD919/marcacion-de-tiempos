import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { etiquetaOpcion } from "@/lib/catalogo/nombres";
import {
  CONSTANCIAS_PATH, constanciasHref, parseConstanciaFilters,
} from "@/lib/reportes/constancia";
import { listCatalogo } from "@/lib/server/catalogoService";
import { getConstanciasLote } from "@/lib/server/constanciaService";
import { ConstanciaDocumento } from "../constancia-documento";
import { PrintButton } from "../[userId]/print-button";

export const metadata: Metadata = { title: "Constancias en lote" };

const countFormat = new Intl.NumberFormat("es-CO");
const dayText = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

export default async function ConstanciasLotePage({ searchParams }: PageProps<"/admin/reportes/constancias/lote">) {
  const query = await searchParams;
  const filters = parseConstanciaFilters(query);
  const now = new Date();
  const [lote, catalogo] = await Promise.all([getConstanciasLote(filters, query, now), listCatalogo()]);
  const volver = constanciasHref(filters, { page: 1 });

  const desde = dayText(query.desde);
  const hasta = dayText(query.hasta);
  const dondeNombres = [
    catalogo.instituciones.find((i) => i.id === filters.institucion),
    catalogo.sedes.find((s) => s.id === filters.sede),
  ].flatMap((item) => (item ? [etiquetaOpcion(item)] : []));
  const periodoTexto = desde || hasta
    ? `período ${desde ?? "desde su inicio"} al ${hasta ?? "hoy"}`
    : "período: desde la fecha de inicio de cada persona hasta hoy";

  return (
    <div className="flex flex-col gap-6 px-8 py-6 print:gap-0 print:p-0">
      <section className="flex flex-col gap-4 print:hidden">
        <div>
          <h1 className="text-[27px] font-bold tracking-[-0.02em] text-navy">Constancias en lote</h1>
          {lote.estado === "ok" && (
            <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
              {countFormat.format(lote.constancias.length)} {lote.constancias.length === 1 ? "constancia" : "constancias"}
              {dondeNombres.length > 0 && ` · ${dondeNombres.join(" · ")}`} · {periodoTexto}
            </p>
          )}
        </div>
        <form method="get" className="flex flex-wrap items-end gap-3">
          {(["q", "tipo", "institucion", "sede"] as const).map((key) =>
            filters[key] !== undefined ? <input key={key} type="hidden" name={key} value={String(filters[key])} /> : null
          )}
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy">
            Desde
            <input type="date" name="desde" defaultValue={desde} className="h-9 rounded-md border-[1.5px] border-input bg-white px-3 text-sm font-normal tabular-nums" />
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy">
            Hasta
            <input type="date" name="hasta" defaultValue={hasta} className="h-9 rounded-md border-[1.5px] border-input bg-white px-3 text-sm font-normal tabular-nums" />
          </label>
          <button type="submit" className={buttonVariants({ variant: "outline" })}>Actualizar período</button>
          <div className="ml-auto flex gap-2.5">
            <Link href={volver} className={buttonVariants({ variant: "outline" })}>Volver</Link>
            {lote.estado === "ok" && lote.constancias.length > 0 && <PrintButton />}
          </div>
        </form>
      </section>

      {lote.estado === "falta-filtro" && (
        <Aviso titulo="Elige una institución o una sede para imprimir sus constancias." volver={volver} />
      )}
      {lote.estado === "demasiadas" && (
        <Aviso
          titulo={`Son ${countFormat.format(lote.total)} personas: filtra también por sede o tipo para imprimir hasta ${lote.max} a la vez.`}
          volver={volver}
        />
      )}
      {lote.estado === "ok" && lote.constancias.length === 0 && (
        <div className="flex flex-col items-center gap-3 px-8 py-20 text-center print:hidden">
          <p className="text-[17px] font-semibold text-navy">Ninguna persona coincide con estos filtros</p>
          <p className="max-w-[48ch] text-sm text-muted-foreground">Prueba con otra búsqueda o quita algún filtro.</p>
          <Link href={CONSTANCIAS_PATH} className={buttonVariants({ variant: "outline" })}>Quitar filtros</Link>
        </div>
      )}
      {lote.estado === "ok" && lote.constancias.map((constancia, index) => (
        <ConstanciaDocumento
          key={constancia.user.id}
          constancia={constancia}
          emitida={now}
          titulo="h2"
          className={index < lote.constancias.length - 1 ? "print:break-after-page" : ""}
        />
      ))}
    </div>
  );
}

function Aviso({ titulo, volver }: { titulo: string; volver: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-8 py-20 text-center print:hidden">
      <p className="max-w-[56ch] text-[17px] font-semibold text-navy">{titulo}</p>
      <Link href={volver} className={buttonVariants({ variant: "outline" })}>Volver a la lista</Link>
    </div>
  );
}
