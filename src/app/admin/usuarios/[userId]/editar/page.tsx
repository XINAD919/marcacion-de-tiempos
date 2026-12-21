import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listCatalogo } from "@/lib/server/catalogoService";
import { dbDateToIso, getUsuario } from "@/lib/server/usuarioService";
import { formatHorasPrevias } from "@/lib/usuarios/horasPrevias";
import { UsuarioForm } from "../../_form/usuario-form";

export const metadata: Metadata = { title: "Editar usuario" };

// Se escribe en el servidor (hora de la fundación): en el cliente cambiaría con la zona del navegador.
const longDate = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric" });

export default async function EditarUsuarioPage({ params }: PageProps<"/admin/usuarios/[userId]/editar">) {
  const { userId } = await params;
  const [user, { instituciones, sedes }] = await Promise.all([getUsuario(userId), listCatalogo()]);
  if (!user) notFound();

  return (
    <UsuarioForm
      userId={user.id}
      fotos={user.fotos}
      carnet={{
        enviadoEn: user.carnet?.enviadoEn?.toISOString() ?? null,
        enviadoA: user.carnet?.enviadoA ?? null,
      }}
      instituciones={instituciones}
      sedes={sedes}
      previasEditadas={
        user.minutosPreviosEditadoEn
          ? { fecha: longDate.format(user.minutosPreviosEditadoEn), por: user.minutosPreviosEditadoPor?.nombre ?? null }
          : null
      }
      defaults={{
        tipo: user.tipo === "natural" ? "natural" : "practicante",
        nombre: user.nombre,
        cedula: user.cedula,
        email: user.email ?? "",
        institucionId: user.institucionId ? String(user.institucionId) : "",
        sedeId: user.sedeId ? String(user.sedeId) : "",
        // 0 es el valor por defecto de la migración para usuarios anteriores a 4c.
        horasRequeridas: user.horasRequeridas > 0 ? String(user.horasRequeridas) : "",
        fechaInicio: dbDateToIso(user.fechaInicio),
        horaInicio: user.horaInicio ?? "",
        horaFin: user.horaFin ?? "",
        activo: user.activo ? "true" : "false",
        tieneHorasPrevias: user.minutosPrevios > 0 ? "on" : "",
        horasPrevias: formatHorasPrevias(user.minutosPrevios),
      }}
    />
  );
}
