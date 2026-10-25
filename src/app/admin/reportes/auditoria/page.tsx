import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ACCIONES_AUDITORIA, ACCION_LABEL, AUDITORIA_DEFAULTS, AUDITORIA_ORDER, AUDITORIA_PATH, PERIODOS_AUDITORIA,
  auditoriaExportHref, auditoriaHref, describirCambio, diaMarcado, formatFechaAuditoria, parseAuditoriaFilters,
} from "@/lib/reportes/auditoria";
import { getAuditoria, listAdminsParaAuditoria } from "@/lib/server/auditoriaService";
import { PAGE_SIZE } from "@/lib/server/usuarioService";
import { FiltersBar } from "../filters-bar";
import { Pagination } from "../pagination";

export const metadata: Metadata = { title: "Auditoría de correcciones" };

const countFormat = new Intl.NumberFormat("es-CO");

export default async function AuditoriaPage({ searchParams }: PageProps<"/admin/reportes/auditoria">) {
  const filters = parseAuditoriaFilters(await searchParams);
  const [{ events, resumen }, admins] = await Promise.all([getAuditoria(filters), listAdminsParaAuditoria()]);

  const total = events.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const rows = events.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const hasFilters = Boolean(filters.q || filters.admin || filters.accion || filters.periodo !== AUDITORIA_DEFAULTS.periodo);

  return (
    <>
      <PageHeader
        title="Auditoría de correcciones"
        description={`${countFormat.format(total)} correcciones hechas por coordinación`}
        actions={total > 0 && <a href={auditoriaExportHref(filters)} className={buttonVariants({ variant: "success" })}>Exportar a Excel</a>}
      >
        <FiltersBar
          basePath={AUDITORIA_PATH} order={AUDITORIA_ORDER} params={{ ...filters }} defaults={AUDITORIA_DEFAULTS}
          defs={[
            { key: "periodo", label: "Período", options: PERIODOS_AUDITORIA.map((p) => ({ value: p.value, label: p.label })) },
            { key: "admin", label: "Administrador", options: admins.map((a) => ({ value: a.id, label: a.nombre })) },
            { key: "accion", label: "Acción", options: ACCIONES_AUDITORIA.map((a) => ({ value: a, label: ACCION_LABEL[a] })) },
          ]}
        />
      </PageHeader>

      {total === 0 ? (
        <div className="flex flex-col items-center gap-3 px-8 py-20 text-center">
          <p className="text-[17px] font-semibold text-navy">{hasFilters ? "Ninguna corrección coincide con estos filtros" : "Todavía no hay correcciones"}</p>
          <p className="max-w-[48ch] text-sm text-muted-foreground">{hasFilters ? "Prueba con otro período o quita algún filtro." : "Cuando coordinación registre, corrija o anule una marcación, quedará aquí."}</p>
          {hasFilters && <Link href={AUDITORIA_PATH} className={buttonVariants({ variant: "outline" })}>Quitar filtros</Link>}
        </div>
      ) : (
        <>
          <div className="mx-8 mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <Resumen titulo="Correcciones por administrador" items={resumen.porAdmin} />
            <Resumen titulo="Personas con más correcciones" items={resumen.porPersona} />
          </div>
          <div className="mx-8 my-6 overflow-hidden rounded-xl border border-border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead><TableHead>Persona</TableHead><TableHead>Acción</TableHead>
                  <TableHead>Administrador</TableHead><TableHead>Motivo</TableHead><TableHead>Antes → Después</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((e) => {
                  const { antes, despues } = describirCambio(e);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">{formatFechaAuditoria(e.fecha)}</TableCell>
                      <TableCell>
                        <Link href={`/admin/usuarios/${e.persona.id}`} className="font-semibold text-brand-red-ink hover:underline">{e.persona.nombre}</Link>
                      </TableCell>
                      <TableCell className="font-semibold text-navy">
                        {ACCION_LABEL[e.accion]}
                        {e.deducida && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(deducida)</span>}
                      </TableCell>
                      <TableCell>{e.admin ?? "—"}</TableCell>
                      <TableCell className="max-w-72 whitespace-normal">{e.motivo ?? "—"}</TableCell>
                      <TableCell className="whitespace-normal tabular-nums">
                        <span>{antes} → {despues}</span>
                        <span className="block text-xs text-muted-foreground">Día marcado: {diaMarcado(e)}</span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination page={page} pages={pages} from={from} to={to} total={total} suffix=" correcciones" hrefFor={(n) => auditoriaHref(filters, { page: n })} />
          </div>
        </>
      )}
    </>
  );
}

function Resumen({ titulo, items }: { titulo: string; items: { id: string; nombre: string; total: number }[] }) {
  return (
    <section className="rounded-xl border border-border bg-white p-4">
      <h2 className="mb-2 text-[11.5px] font-semibold tracking-[.08em] text-muted-foreground uppercase">{titulo}</h2>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 text-sm text-navy">
            <span>{item.nombre}</span>
            <span className="font-bold tabular-nums">{countFormat.format(item.total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
