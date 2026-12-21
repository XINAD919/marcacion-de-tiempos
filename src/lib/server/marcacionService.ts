import type { Prisma } from "@prisma/client";
import { type ConfigValues, reglasPara } from "@/lib/configRules";
import { describeAfiliacion } from "@/lib/usuarios/tipoUsuario";
import { earlyExitUntil, lateMinutes } from "./markingRules";
import { MARCACION_VALIDA } from "./marcacionValida";
import { prisma } from "./prisma";
import { AFILIACION_INCLUDE } from "./usuarioService";
import { accumulatedMs, sumWorkedMs } from "./workedTime";

export type UsuarioMarcacion = Prisma.UserGetPayload<{ include: typeof AFILIACION_INCLUDE }>;

function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

interface MarkInput {
  metodo: "face" | "qr";
  /** Distancia facial; `null` en marcaciones por QR. */
  confianza: number | null;
  /** IP del kiosko (ver `origenMarcacion`). */
  deviceId: string;
  /** Kiosko identificado por esa IP; `null` si la petición no trajo IP. */
  kioskoId: number | null;
}

type Decision =
  | { bloqueado: false; tipo: "IN" | "OUT"; marcadoEn: Date }
  | { bloqueado: true; entrada: Date; disponibleDesde: Date };

/** Reintentos ante P2034 (interbloqueo o conflicto de escritura entre transacciones). */
const MAX_INTENTOS = 4;

function esConflictoDeTransaccion(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2034";
}

/**
 * Lee la última marcación válida del día y escribe la siguiente en una sola
 * transacción serializable. Sin ella, dos kioskos (o rostro + QR) que
 * reconocen a la misma persona a la vez leen la misma «última marcación» y
 * registran dos ENTRADAS (o dos SALIDAS) seguidas.
 */
async function decidirYRegistrar(
  userId: string,
  minMinutosAntesSalida: number,
  data: MarkInput
): Promise<Decision> {
  for (let intento = 1; ; intento++) {
    try {
      return await prisma.$transaction(
        async (tx): Promise<Decision> => {
          // Turno por persona: el resto de marcaciones de este usuario espera
          // aquí en vez de leer en paralelo e interbloquearse al insertar.
          // No toca a otros usuarios, que siguen marcando sin esperar.
          await tx.$queryRaw`SELECT [id] FROM [dbo].[User] WITH (UPDLOCK, ROWLOCK) WHERE [id] = ${userId}`;

          const lastLogToday = await tx.attendanceLog.findFirst({
            where: { userId, marcadoEn: { gte: startOfToday() }, ...MARCACION_VALIDA },
            orderBy: { marcadoEn: "desc" },
          });
          const tipo = lastLogToday?.tipo === "IN" ? "OUT" : "IN";
          const now = new Date();

          // Salida demasiado pronto: casi siempre es alguien que pasó dos veces por
          // el kiosko. No se registra nada; coordinación puede marcarla a mano.
          if (lastLogToday && tipo === "OUT") {
            const disponibleDesde = earlyExitUntil(lastLogToday.marcadoEn, now, minMinutosAntesSalida);
            if (disponibleDesde) return { bloqueado: true, entrada: lastLogToday.marcadoEn, disponibleDesde };
          }

          await tx.attendanceLog.create({ data: { userId, tipo, marcadoEn: now, ...data }, select: { id: true } });
          return { bloqueado: false, tipo, marcadoEn: now };
        },
        { isolationLevel: "Serializable" }
      );
    } catch (error) {
      if (!esConflictoDeTransaccion(error) || intento >= MAX_INTENTOS) throw error;
      // Espera corta y aleatoria para que los reintentos no vuelvan a chocar.
      await new Promise((resolve) => setTimeout(resolve, 20 * intento + Math.random() * 30));
    }
  }
}

/**
 * Registra ENTRADA o SALIDA de alguien ya identificado (por rostro o por el
 * QR del carnet) y arma la respuesta que pinta el kiosko.
 */
export async function registrarMarcacion(
  user: UsuarioMarcacion,
  config: ConfigValues,
  { metodo, confianza, deviceId, kioskoId }: MarkInput
) {
  // Tolerancia y mínimo antes de la salida dependen del tipo de usuario.
  const reglas = reglasPara(config, user.tipo);
  const decision = await decidirYRegistrar(user.id, reglas.minMinutosAntesSalida, {
    metodo,
    confianza,
    deviceId,
    kioskoId,
  });

  if (decision.bloqueado) {
    console.info(`[marcacion] Salida anticipada rechazada: userId=${user.id} deviceId=${deviceId}`);
    return {
      matched: true,
      bloqueado: "salida-anticipada",
      nombre: user.nombre,
      entrada: decision.entrada.toISOString(),
      disponibleDesde: decision.disponibleDesde.toISOString(),
    };
  }

  const { tipo, marcadoEn } = decision;
  const base = {
    matched: true,
    nombre: user.nombre,
    afiliacion: describeAfiliacion(user),
    hora: marcadoEn.toISOString(),
    tipo,
  };

  if (tipo === "IN") {
    // La llegada tarde se deriva del horario; no se guarda en el registro.
    return { ...base, tardeMin: lateMinutes(marcadoEn, user.horaInicio, reglas.toleranciaLlegadaMin) };
  }

  // La salida muestra en el kiosko la jornada del día y las horas acumuladas;
  // ambas se derivan de los registros (más las horas previas a la app en el acumulado).
  const marks = await prisma.attendanceLog.findMany({
    where: { userId: user.id, ...MARCACION_VALIDA },
    select: { tipo: true, marcadoEn: true },
  });
  const today = startOfToday();
  const options = { maxDailyMs: config.jornadaMaximaHoras * 60 * 60 * 1000 };

  return {
    ...base,
    jornadaMs: sumWorkedMs(marks.filter((mark) => mark.marcadoEn >= today), options),
    acumuladoMs: accumulatedMs(user.minutosPrevios, marks, options),
  };
}
