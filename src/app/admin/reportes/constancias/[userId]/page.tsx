import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { constanciaExportHref, CONSTANCIAS_PATH } from "@/lib/reportes/constancia";
import { toDayParam } from "@/lib/reportes/dates";
import { getConstancia } from "@/lib/server/constanciaService";
import { ConstanciaDocumento } from "../constancia-documento";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Constancia de horas" };

export default async function ConstanciaPage({ params, searchParams }: PageProps<"/admin/reportes/constancias/[userId]">) {
  const { userId } = await params;
  const now = new Date();
  const data = await getConstancia(userId, await searchParams, now);
  if (!data) notFound();

  const { user, periodo } = data;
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

      <ConstanciaDocumento constancia={data} emitida={now} />
    </div>
  );
}
