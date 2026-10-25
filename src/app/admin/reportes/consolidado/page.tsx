import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { ProgressBar } from "@/components/admin/progress-bar";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TIPOS_INSTITUCION, TIPO_INSTITUCION_LABEL } from "@/lib/catalogo/institucion";
import { etiquetaOpcion } from "@/lib/catalogo/nombres";
import {
  CONSOLIDADO_DEFAULTS, CONSOLIDADO_ORDER, CONSOLIDADO_PATH, type ConsolidadoGrupo,
  consolidadoExportHref, consolidadoHref, parseConsolidadoFilters,
} from "@/lib/reportes/consolidado";
import { cumplimientoHref } from "@/lib/reportes/filters";
import { msToHours } from "@/lib/reportes/progress";
import { listCatalogo } from "@/lib/server/catalogoService";
import { getConsolidado } from "@/lib/server/reporteService";
import { cn } from "@/lib/utils";
import { FiltersBar } from "../filters-bar";

export const metadata: Metadata = { title: "Por institución y sede" };

const countFormat = new Intl.NumberFormat("es-CO");
const hoursFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const hours = (ms: number) => hoursFormat.format(msToHours(ms));

export default async function ConsolidadoPage({ searchParams }: PageProps<"/admin/reportes/consolidado">) {
  const filters = parseConsolidadoFilters(await searchParams);
  const [{ grupos, totales }, catalogo] = await Promise.all([getConsolidado(filters), listCatalogo()]);
  const porInstitucion = filters.agrupar === "institucion";
  const hasFilters = Boolean(filters.tipoInstitucion || filters.sede || filters.institucion || filters.estado === "todos");

  return (
    <>
      <PageHeader
        title="Por institución y sede"
        description={`${countFormat.format(totales.activos)} practicantes activos en ${countFormat.format(grupos.length)} ${porInstitucion ? "instituciones" : "sedes"}`}
        actions={grupos.length > 0 && <a href={consolidadoExportHref(filters)} className={buttonVariants({ variant: "success" })}>Exportar a Excel</a>}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div role="group" aria-label="Agrupar por" className="flex items-center gap-2 text-sm font-medium text-navy">
            Agrupar por
            {(["institucion", "sede"] as const).map((value) => (
              <Link
                key={value} href={consolidadoHref(filters, { agrupar: value })} aria-current={filters.agrupar === value ? "true" : undefined}
                className={cn(
                  "flex h-10.5 items-center rounded-lg border-[1.5px] px-3.5 text-sm font-semibold",
                  filters.agrupar === value ? "border-navy bg-navy text-white" : "border-input bg-white text-navy hover:bg-bone-2"
                )}
              >
                {value === "institucion" ? "Institución" : "Sede"}
              </Link>
            ))}
          </div>
          <FiltersBar
            basePath={CONSOLIDADO_PATH} order={CONSOLIDADO_ORDER} params={{ ...filters }} defaults={CONSOLIDADO_DEFAULTS}
            defs={[
              { key: "tipoInstitucion", label: "Tipo de institución", options: TIPOS_INSTITUCION.map((value) => ({ value, label: TIPO_INSTITUCION_LABEL[value] })) },
              { key: "institucion", label: "Institución", options: catalogo.instituciones.map((item) => ({ value: String(item.id), label: etiquetaOpcion(item) })) },
              { key: "sede", label: "Sede", options: catalogo.sedes.map((item) => ({ value: String(item.id), label: etiquetaOpcion(item) })) },
              { key: "estado", label: "Solo activos", options: [{ value: "activos", label: "Solo activos", chip: "Solo activos" }], offValue: "todos" },
            ]}
          />
        </div>
      </PageHeader>

      {grupos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-8 py-20 text-center">
          <p className="text-[17px] font-semibold text-navy">{hasFilters ? "Ningún grupo coincide con estos filtros" : "Todavía no hay practicantes"}</p>
          <p className="max-w-[48ch] text-sm text-muted-foreground">{hasFilters ? "Prueba con otro filtro o quítalos todos." : "Cuando haya practicantes, aquí verás las cifras por institución y sede."}</p>
          {hasFilters && <Link href={CONSOLIDADO_PATH} className={buttonVariants({ variant: "outline" })}>Quitar filtros</Link>}
        </div>
      ) : (
        <div className="mx-8 my-6 overflow-hidden rounded-xl border border-border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{porInstitucion ? "Institución" : "Sede"}</TableHead>
                <TableHead className="text-right">Activos</TableHead>
                <TableHead className="text-right">Horas acumuladas</TableHead>
                <TableHead>Avance promedio</TableHead>
                <TableHead className="text-right">En curso</TableHead>
                <TableHead className="text-right">Por finalizar</TableHead>
                <TableHead className="text-right">Completados</TableHead>
                <TableHead className="text-right">En riesgo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {grupos.map((grupo) => <GrupoRow key={grupo.id ?? "sin"} grupo={grupo} porInstitucion={porInstitucion} />)}
              <GrupoRow grupo={totales} porInstitucion={porInstitucion} total />
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}

function GrupoRow({ grupo, porInstitucion, total = false }: { grupo: ConsolidadoGrupo; porInstitucion: boolean; total?: boolean }) {
  const href = grupo.id === null ? null : cumplimientoHref(
    {}, porInstitucion ? { institucion: grupo.id } : { sede: grupo.id }
  );
  return (
    <TableRow className={total ? "bg-bone-2 font-bold" : undefined}>
      <TableCell className="font-semibold text-navy">
        {href ? <Link href={href} className="text-brand-red-ink hover:underline">{grupo.nombre}</Link> : grupo.nombre}
      </TableCell>
      <TableCell className="text-right tabular-nums">{countFormat.format(grupo.activos)}</TableCell>
      <TableCell className="text-right font-semibold text-navy tabular-nums">{hours(grupo.workedMs)} h</TableCell>
      <TableCell className="min-w-40">
        {grupo.avancePromedio === null ? <span className="text-muted-foreground">—</span> : (
          <div className="flex items-center gap-2.5">
            <ProgressBar percent={grupo.avancePromedio} label={`Avance promedio de ${grupo.nombre}`} className="w-24" />
            <span className="text-[13px] font-semibold text-navy tabular-nums">{grupo.avancePromedio}%</span>
          </div>
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">{countFormat.format(grupo.enCurso)}</TableCell>
      <TableCell className="text-right tabular-nums">{countFormat.format(grupo.porFinalizar)}</TableCell>
      <TableCell className="text-right tabular-nums">{countFormat.format(grupo.completados)}</TableCell>
      <TableCell className="text-right tabular-nums">
        {grupo.enRiesgo > 0 ? <span className="font-semibold text-brand-red-ink">{countFormat.format(grupo.enRiesgo)}</span> : "0"}
      </TableCell>
    </TableRow>
  );
}
