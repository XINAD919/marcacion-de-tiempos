import { NextResponse } from "next/server";
import { clientIp } from "@/lib/server/clientIp";
import { identificarKiosko } from "@/lib/server/kioskoService";

/**
 * El kiosko avisa que sigue abierto (al cargar y cada minuto) y pregunta quién
 * es, para mostrar su sede y número. La primera vez que el servidor ve una IP,
 * la registra como kiosko «sin registrar» para que coordinación le asigne
 * número y sede en Configuración. Público, como el resto de /api/marcacion.
 */
export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  if (!ip) return NextResponse.json({ numero: null, sede: null });

  const { numero, sede } = await identificarKiosko(ip);
  return NextResponse.json({ numero, sede });
}
