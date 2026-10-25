import { NextResponse } from "next/server";
import { constanciaExportRows } from "@/lib/reportes/constancia";
import { toDayParam } from "@/lib/reportes/dates";
import { auth } from "@/lib/server/auth";
import { getConstancia } from "@/lib/server/constanciaService";
import { buildWorkbook } from "@/lib/server/excel";

export async function GET(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { userId } = await params;
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const constancia = await getConstancia(userId, query);
  if (!constancia) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });

  const { user, periodo, dias } = constancia;
  const persona = {
    Nombre: user.nombre,
    Cédula: user.cedula,
    Institución: user.institucion ?? "",
    Sede: user.sede ?? "",
    Desde: toDayParam(periodo.desde),
    Hasta: toDayParam(periodo.hasta),
  };
  // Los datos de la persona y el período repiten en cada fila para que el archivo se lea solo.
  const rows = constanciaExportRows(dias).map((row) => ({ ...persona, ...row }));
  const file = buildWorkbook(rows, "Constancia");

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="constancia-${user.cedula}-${toDayParam(periodo.desde)}-${toDayParam(periodo.hasta)}.xlsx"`,
    },
  });
}
