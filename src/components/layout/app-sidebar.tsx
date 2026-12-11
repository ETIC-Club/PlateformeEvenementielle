"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarCheckIcon,
  CalendarDaysIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  ScanLineIcon,
  UserCogIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { api, ApiError } from "@/lib/api-client";
import type { SessionUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { PAGE_ACCESS } from "@/lib/routes";

// Participants, sessions de scan et QR & badges sont des onglets d'un événement, pas du menu.
// Qui voit quoi : `PAGE_ACCESS` (src/lib/routes.ts).
const NAV_ITEMS = [
  { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboardIcon },
  { href: "/events", label: "Événements", icon: CalendarDaysIcon },
  { href: "/scan", label: "Scan", icon: ScanLineIcon },
  { href: "/users", label: "Comptes", icon: UserCogIcon },
];

export function AppSidebar({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setOpenMobile } = useSidebar();
  const [loggingOut, setLoggingOut] = useState(false);
  const items = NAV_ITEMS.filter((item) => PAGE_ACCESS[item.href]?.includes(user.role));

  async function logout() {
    setLoggingOut(true);
    try {
      await api.post("/api/auth/logout");
    } catch (error) {
      // 401 : la session n'existe déjà plus, on peut sortir.
      if (!(error instanceof ApiError && error.status === 401)) {
        toast.error("Déconnexion impossible, réessayez.");
        setLoggingOut(false);
        return;
      }
    }
    queryClient.clear(); // pas de données d'un compte visibles par le suivant
    router.replace("/login");
    router.refresh();
  }

  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1">
          <CalendarCheckIcon aria-hidden className="size-5 shrink-0" />
          <span className="text-sm leading-tight font-semibold">Plateforme Événementielle</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Menu principal">
              <SidebarMenu>
                {items.map(({ href, label, icon: Icon }) => {
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton
                        isActive={active}
                        render={<Link href={href} aria-current={active ? "page" : undefined} />}
                        onClick={() => setOpenMobile(false)}
                      >
                        <Icon aria-hidden />
                        <span>{label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <div className="px-2 pt-1">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="text-muted-foreground text-xs">{ROLE_LABELS[user.role]}</p>
        </div>
        <Button type="button" variant="outline" onClick={logout} disabled={loggingOut}>
          <LogOutIcon aria-hidden />
          Se déconnecter
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
