import { NextResponse } from "next/server";
import { consolidadoExportRows, parseConsolidadoFilters } from "@/lib/reportes/consolidado";
import { auth } from "@/lib/server/auth";
import { buildWorkbook } from "@/lib/server/excel";
import { getConsolidado } from "@/lib/server/reporteService";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const filters = parseConsolidadoFilters(Object.fromEntries(new URL(request.url).searchParams));
  const result = await getConsolidado(filters);
  const file = buildWorkbook(consolidadoExportRows(result, filters.agrupar), "Consolidado");

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="consolidado-${filters.agrupar}.xlsx"`,
    },
  });
}
