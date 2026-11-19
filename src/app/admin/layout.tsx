import { redirect } from "next/navigation";
import { Toaster } from "@/components/ui/sonner";
import { Sidebar } from "@/components/admin/sidebar";
import { auth, signOut } from "@/lib/server/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  async function logout() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    // Al imprimir va en bloque: Chromium recorta el final de un flex de fila que se parte entre páginas.
    <div className="flex min-h-dvh bg-bone print:block print:bg-white">
      <Sidebar
        nombre={session.user.name ?? "Administrador"}
        email={session.user.email ?? ""}
        logoutAction={logout}
      />
      <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      <Toaster position="bottom-right" />
    </div>
  );
}
