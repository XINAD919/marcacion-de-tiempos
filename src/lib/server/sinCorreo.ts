import type { Prisma } from "@prisma/client";

/** Activos sin correo: no les llega el carnet virtual. Lo usan el filtro de Usuarios y el envío masivo. */
export const SIN_CORREO_WHERE = {
  activo: true,
  OR: [{ email: null }, { email: "" }],
} as const satisfies Prisma.UserWhereInput;
