"use client";

// Cadre commun des pages d'un événement : en-tête (nom, date, lieu) et onglets.
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/state-views";
import { buttonVariants } from "@/components/ui/button";
import type { EventDto } from "@/features/events/schemas";
import { api, ApiError } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const TABS = [
  { path: "", label: "Aperçu" },
  { path: "/participants", label: "Participants" },
  // « de scan » est masqué sur téléphone pour que les quatre onglets tiennent à l'écran.
  { path: "/sessions", label: "Sessions", wide: " de scan" },
  { path: "/badges", label: "QR & badges" },
];

export function EventShell({ eventId, children }: { eventId: string; children: ReactNode }) {
  const pathname = usePathname();
  const query = useQuery({
    queryKey: ["events", eventId],
    queryFn: ({ signal }) => api.get<EventDto>(`/api/events/${eventId}`, undefined, signal),
  });

  const backLink = (
    <Link
      href="/events"
      className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1 text-sm"
    >
      <ArrowLeftIcon aria-hidden className="size-4" />
      Événements
    </Link>
  );

  // Événement introuvable (ou id invalide) : rien d'autre à afficher.
  const status = query.error instanceof ApiError ? query.error.status : undefined;
  if (status === 404 || status === 400) {
    return (
      <>
        {backLink}
        <EmptyState title="Événement introuvable" description="Il a peut-être été supprimé." />
      </>
    );
  }

  const event = query.data;
  return (
    <>
      {backLink}
      {event ? (
        <PageHeader
          title={event.name}
          description={[formatDateTime(event.startsAt), event.location].filter(Boolean).join(" · ")}
        />
      ) : query.error ? (
        <div className="mb-6">
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        </div>
      ) : (
        <div className="mb-6">
          <LoadingState lines={2} />
        </div>
      )}

      <nav
        aria-label="Rubriques de l'événement"
        className="mb-6 flex gap-1 overflow-x-auto border-b pb-2"
      >
        {TABS.map(({ path, label, wide }) => {
          const href = `/events/${eventId}${path}`;
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                buttonVariants({ variant: active ? "secondary" : "ghost", size: "sm" }),
                "max-sm:px-2",
              )}
            >
              {label}
              {wide && <span className="hidden sm:inline">{wide}</span>}
            </Link>
          );
        })}
      </nav>
      {children}
    </>
  );
}
