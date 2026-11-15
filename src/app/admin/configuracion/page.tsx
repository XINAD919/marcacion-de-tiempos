import type { Metadata } from "next";
import { listAdmins } from "@/lib/server/adminService";
import { auth } from "@/lib/server/auth";
import { listCatalogo } from "@/lib/server/catalogoService";
import { getConfig } from "@/lib/server/config";
import { listKioskos } from "@/lib/server/kioskoService";
import { getSmtpSettings } from "@/lib/server/mailer";
import { AdminsPanel } from "./admins-panel";
import { ConfigForm } from "./config-form";
import { KioskosPanel } from "./kioskos-panel";
import { PruebaCorreo } from "./prueba-correo";
import { SmtpForm } from "./smtp-form";

export const metadata: Metadata = { title: "Configuración" };

export default async function ConfiguracionPage() {
  // Un solo «ahora» para el estado en línea y la última actividad de los kioskos.
  const ahora = new Date();
  const [session, config, administradores, smtp, kioskos, { sedes }] = await Promise.all([
    auth(),
    getConfig(),
    listAdmins(),
    getSmtpSettings(),
    listKioskos(ahora),
    listCatalogo(),
  ]);

  return (
    <ConfigForm
      config={config}
      aside={<AdminsPanel administradores={administradores} currentAdminId={session?.user?.id ?? ""} />}
    >
      <KioskosPanel kioskos={kioskos} sedes={sedes} ahora={ahora} />
      <SmtpForm smtp={smtp} />
      <PruebaCorreo configured={smtp !== null} defaultTo={session?.user?.email ?? ""} />
    </ConfigForm>
  );
}
