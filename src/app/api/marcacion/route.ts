import { NextResponse } from "next/server";
import {
  MultipleFacesDetectedError,
  NoFaceDetectedError,
  getFaceDescriptor,
} from "@/lib/server/faceEngine";
import { matchThresholdFor } from "@/lib/configRules";
import { getConfig } from "@/lib/server/config";
import { findMatch } from "@/lib/server/faceMatcher";
import { origenMarcacion } from "@/lib/server/kioskoService";
import { registrarMarcacion } from "@/lib/server/marcacionService";
import { AFILIACION_INCLUDE } from "@/lib/server/usuarioService";
import { prisma } from "@/lib/server/prisma";

const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/png"]);
const MAX_PHOTO_SIZE_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  const formData = await request.formData();
  const foto = formData.get("foto");

  if (!(foto instanceof Blob)) {
    return NextResponse.json({ error: "Falta la foto" }, { status: 400 });
  }

  if (!ALLOWED_PHOTO_TYPES.has(foto.type)) {
    return NextResponse.json({ error: "Formato de imagen no soportado" }, { status: 400 });
  }

  if (foto.size > MAX_PHOTO_SIZE_BYTES) {
    return NextResponse.json({ error: "La imagen es demasiado grande" }, { status: 400 });
  }

  const buffer = Buffer.from(await foto.arrayBuffer());

  let descriptor: Float32Array;
  try {
    descriptor = await getFaceDescriptor(buffer);
  } catch (error) {
    if (error instanceof NoFaceDetectedError) {
      return NextResponse.json({ error: "No se detectó ningún rostro" }, { status: 422 });
    }
    if (error instanceof MultipleFacesDetectedError) {
      return NextResponse.json(
        { error: "Se detectaron varios rostros, asegúrate de estar solo frente a la cámara" },
        { status: 422 }
      );
    }
    throw error;
  }

  // El kiosko lo identifica el servidor por su IP, no lo que diga el navegador.
  const [{ deviceId, kioskoId }, config] = await Promise.all([origenMarcacion(request.headers), getConfig()]);
  const match = await findMatch(descriptor, matchThresholdFor(config.exigenciaReconocimiento));
  if (!match) {
    console.info(
      `[marcacion] Sin coincidencia: deviceId=${deviceId} en=${new Date().toISOString()}`
    );
    // El kiosko cuenta los fallos seguidos y ofrece el QR al llegar a este número.
    return NextResponse.json({ matched: false, intentosAntesQr: config.intentosAntesQr });
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: match.userId }, include: AFILIACION_INCLUDE });
  console.info(
    `[marcacion] Coincidencia: userId=${user.id} distance=${match.distance} deviceId=${deviceId}`
  );
  return NextResponse.json(
    await registrarMarcacion(user, config, { metodo: "face", confianza: match.distance, deviceId, kioskoId })
  );
}
