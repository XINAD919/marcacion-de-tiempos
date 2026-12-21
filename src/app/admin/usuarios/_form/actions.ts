"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/server/auth";
import { createUsuario, updateUsuario } from "@/lib/server/usuarioService";
import { type UsuarioErrors, type UsuarioField, validateUsuarioInput } from "@/lib/usuarios/userInput";

export type UsuarioFormState =
  | { status: "idle" }
  | {
      status: "invalid";
      errors: UsuarioErrors;
      /** Persona que ya tiene la cédula, para enlazar "Ver usuario". */
      duplicate?: { id: string; nombre: string };
      /** Lo escrito: React 19 reinicia el formulario tras la acción. */
      values: Record<string, string>;
    }
  | { status: "error"; message: string; values: Record<string, string> }
  /** Guardado: el cliente avisa y navega a `redirectTo` (así el aviso sobrevive al cambio de página). */
  | { status: "saved"; redirectTo: string; values: Record<string, string> };

const FIELDS: (UsuarioField | "activo" | "tieneHorasPrevias")[] = [
  "tipo",
  "nombre",
  "cedula",
  "email",
  "institucionId",
  "sedeId",
  "horasRequeridas",
  "fechaInicio",
  "horaInicio",
  "horaFin",
  "activo",
  "tieneHorasPrevias",
  "horasPrevias",
];

export async function guardarUsuario(
  _previous: UsuarioFormState,
  formData: FormData
): Promise<UsuarioFormState> {
  const values = Object.fromEntries(FIELDS.map((field) => [field, String(formData.get(field) ?? "")]));

  // Las server actions son endpoints públicos: se verifica la sesión aquí.
  const session = await auth();
  const adminId = session?.user?.id;
  if (!adminId) {
    return { status: "error", message: "Tu sesión terminó. Vuelve a iniciar sesión para guardar.", values };
  }

  const validation = validateUsuarioInput(values);
  if (!validation.ok) return { status: "invalid", errors: validation.errors, values };

  const userId = String(formData.get("userId") ?? "");
  const result = userId
    ? await updateUsuario(userId, validation.value, adminId)
    : await createUsuario(validation.value, adminId);

  if (!result.ok) {
    if ("noDisponible" in result) {
      const errors =
        result.noDisponible === "institucionId"
          ? { institucionId: "Esa institución ya no está disponible; elige otra." }
          : { sedeId: "Esa sede ya no está disponible; elige otra." };
      return { status: "invalid", errors, values };
    }
    return {
      status: "invalid",
      errors: { cedula: `Esta cédula ya está registrada a nombre de ${result.duplicate.nombre}.` },
      duplicate: result.duplicate,
      values,
    };
  }

  revalidatePath("/admin/usuarios");
  return {
    status: "saved",
    redirectTo: formData.get("intent") === "enrolar" ? `/admin/enrolar/${result.id}` : "/admin/usuarios",
    values,
  };
}
