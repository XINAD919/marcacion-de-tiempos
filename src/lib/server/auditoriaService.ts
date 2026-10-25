import {
  type AuditoriaFilters, type AuditEvent, type ResumenAuditoria,
  buildAuditEvents, filterAuditEvents, summarizeAudit,
} from "@/lib/reportes/auditoria";
import { prisma } from "./prisma";

export interface AuditoriaResult {
  events: AuditEvent[];
  resumen: ResumenAuditoria;
}

/**
 * Las filas manuales y anuladas son pocas frente al total de marcaciones, así que se
 * traen todas y se derivan y filtran en memoria (la acción de las filas viejas se deduce).
 * Solo lee: nunca modifica marcaciones.
 */
export async function getAuditoria(filters: AuditoriaFilters, now = new Date()): Promise<AuditoriaResult> {
  const rows = await prisma.attendanceLog.findMany({
    where: { OR: [{ metodo: "manual" }, { anuladaEn: { not: null } }] },
    include: {
      user: { select: { nombre: true, cedula: true } },
      registradoPor: { select: { nombre: true } },
      anuladaPor: { select: { nombre: true } },
      reemplazaA: { select: { userId: true, tipo: true, marcadoEn: true, anuladaEn: true, user: { select: { nombre: true } } } },
    },
  });

  const events = buildAuditEvents(
    rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      userNombre: r.user.nombre,
      userCedula: r.user.cedula,
      tipo: r.tipo,
      marcadoEn: r.marcadoEn,
      metodo: r.metodo,
      accion: r.accion,
      registradaEn: r.registradaEn,
      motivo: r.motivo,
      registradoPorId: r.registradoPorId,
      registradoPorNombre: r.registradoPor?.nombre ?? null,
      anuladaEn: r.anuladaEn,
      anuladaPorId: r.anuladaPorId,
      anuladaPorNombre: r.anuladaPor?.nombre ?? null,
      motivoAnulacion: r.motivoAnulacion,
      reemplazaAId: r.reemplazaAId,
      reemplazaA: r.reemplazaA && {
        userId: r.reemplazaA.userId,
        userNombre: r.reemplazaA.user.nombre,
        tipo: r.reemplazaA.tipo,
        marcadoEn: r.reemplazaA.marcadoEn,
        anuladaEn: r.reemplazaA.anuladaEn,
      },
    }))
  );
  const filtered = filterAuditEvents(events, filters, now);
  return { events: filtered, resumen: summarizeAudit(filtered) };
}

export function listAdminsParaAuditoria() {
  return prisma.admin.findMany({ select: { id: true, nombre: true }, orderBy: { nombre: "asc" } });
}
