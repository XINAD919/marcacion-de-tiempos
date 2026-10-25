import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-picker";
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
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-navy">Período</span>
          <DateRangePicker
            key={`${toDayParam(periodo.desde)}_${toDayParam(periodo.hasta)}`}
            aria-label="Período"
            names={{ desde: "desde", hasta: "hasta" }}
            defaultValue={{ desde: toDayParam(periodo.desde), hasta: toDayParam(periodo.hasta) }}
            inicio={user.fechaInicio ? toDayParam(user.fechaInicio) : undefined}
            submitOnApply
          />
        </div>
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
