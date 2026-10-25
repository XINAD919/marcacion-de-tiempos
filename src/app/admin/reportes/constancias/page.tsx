import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { etiquetaOpcion } from "@/lib/catalogo/nombres";
import {
  CONSTANCIAS_ORDER, CONSTANCIAS_PATH, constanciaHref, constanciasHref, constanciasLoteHref, parseConstanciaFilters,
} from "@/lib/reportes/constancia";
import { msToHours } from "@/lib/reportes/progress";
import { listCatalogo } from "@/lib/server/catalogoService";
import { listConstanciaPersonas } from "@/lib/server/constanciaService";
import { PAGE_SIZE } from "@/lib/server/usuarioService";
import { tieneMetaDeHoras } from "@/lib/usuarios/tipoUsuario";
import { TIPO_OPCIONES } from "@/lib/usuarios/filters";
import { formatCedula } from "@/lib/usuarios/userInput";
import { FiltersBar } from "../filters-bar";
import { Pagination } from "../pagination";

export const metadata: Metadata = { title: "Constancias de horas" };

const countFormat = new Intl.NumberFormat("es-CO");
const hoursFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const hours = (ms: number) => hoursFormat.format(msToHours(ms));

export default async function ConstanciasPage({ searchParams }: PageProps<"/admin/reportes/constancias">) {
  const filters = parseConstanciaFilters(await searchParams);
  const [{ rows, total, page, pages }, catalogo] = await Promise.all([listConstanciaPersonas(filters), listCatalogo()]);

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const puedeImprimirTodas = Boolean((filters.institucion || filters.sede) && total > 0);
  const hasFilters = Boolean(filters.q || filters.tipo || filters.institucion || filters.sede);

  return (
    <>
      <PageHeader
        title="Constancias de horas"
        description={`${countFormat.format(total)} personas · elige una para ver su constancia`}
        actions={puedeImprimirTodas && (
          <Link href={constanciasLoteHref(filters)} className={buttonVariants({ variant: "outline" })}>
            Imprimir todas ({countFormat.format(total)})
          </Link>
        )}
      >
        <FiltersBar
          basePath={CONSTANCIAS_PATH} order={CONSTANCIAS_ORDER} params={{ ...filters }}
          defs={[
            { key: "tipo", label: "Tipo", options: TIPO_OPCIONES },
            { key: "institucion", label: "Institución", options: catalogo.instituciones.map((item) => ({ value: String(item.id), label: etiquetaOpcion(item) })) },
            { key: "sede", label: "Sede", options: catalogo.sedes.map((item) => ({ value: String(item.id), label: etiquetaOpcion(item) })) },
          ]}
        />
        {!filters.institucion && !filters.sede && (
          <p className="text-[13px] text-muted-foreground">Filtra por institución o sede para imprimir todas.</p>
        )}
      </PageHeader>

      {total === 0 ? (
        <div className="flex flex-col items-center gap-3 px-8 py-20 text-center">
          <p className="text-[17px] font-semibold text-navy">{hasFilters ? "Ninguna persona coincide con estos filtros" : "Todavía no hay personas registradas"}</p>
          <p className="max-w-[48ch] text-sm text-muted-foreground">{hasFilters ? "Prueba con otra búsqueda o quita algún filtro." : "Cuando haya practicantes o voluntarios, aquí podrás generar su constancia."}</p>
          {hasFilters && <Link href={CONSTANCIAS_PATH} className={buttonVariants({ variant: "outline" })}>Quitar filtros</Link>}
        </div>
      ) : (
        <div className="mx-8 my-6 overflow-hidden rounded-xl border border-border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead><TableHead>Cédula</TableHead>
                <TableHead>Institución</TableHead><TableHead>Sede</TableHead>
                <TableHead className="text-right">Horas cumplidas</TableHead>
                <TableHead><span className="sr-only">Acción</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-semibold text-navy">{row.nombre}</TableCell>
                  <TableCell className="tabular-nums">{formatCedula(row.cedula)}</TableCell>
                  <TableCell>{row.institucion ?? "—"}</TableCell>
                  <TableCell>{row.sede ?? "—"}</TableCell>
                  <TableCell className="text-right font-semibold text-navy tabular-nums">
                    {tieneMetaDeHoras(row.tipo) && row.horasRequeridas > 0 ? `${hours(row.workedMs)} / ${row.horasRequeridas}` : `${hours(row.workedMs)} h`}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link href={constanciaHref(row.id)} className="font-semibold text-brand-red-ink hover:underline">Ver constancia</Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={page} pages={pages} from={from} to={to} total={total} hrefFor={(n) => constanciasHref(filters, { page: n })} />
        </div>
      )}
    </>
  );
}
