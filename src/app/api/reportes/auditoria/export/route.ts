import { NextResponse } from "next/server";
import { auditoriaExportRows, parseAuditoriaFilters } from "@/lib/reportes/auditoria";
import { auth } from "@/lib/server/auth";
import { getAuditoria } from "@/lib/server/auditoriaService";
import { buildWorkbook } from "@/lib/server/excel";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const filters = parseAuditoriaFilters(Object.fromEntries(new URL(request.url).searchParams));
  const { events } = await getAuditoria(filters);
  const file = buildWorkbook(auditoriaExportRows(events), "Auditoría");

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="auditoria-correcciones.xlsx"',
    },
  });
}
