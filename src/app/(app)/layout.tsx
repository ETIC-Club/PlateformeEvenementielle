import type { ReactNode } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { requirePageUser } from "@/lib/auth/page-guard";

/**
 * Toutes les pages connectées passent par ce layout : il exige une session (sinon → /login)
 * et affiche le menu latéral (tiroir sous 768 px).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requirePageUser();
  return (
    <SidebarProvider>
      <AppSidebar user={user} />
      {/* SidebarInset est déjà l'élément <main> de la page. */}
      <SidebarInset className="min-w-0">
        <header className="flex h-14 items-center gap-2 border-b px-3 md:hidden">
          <SidebarTrigger aria-label="Ouvrir le menu" />
          <span className="font-semibold">Plateforme Événementielle</span>
        </header>
        <div className="flex-1 p-4 md:p-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
