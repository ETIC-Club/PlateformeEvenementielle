"use client";

// Tableau de bord (admin) : totaux et présence par événement, rechargés toutes les 10 s.
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { DataTable } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { RateBar, StatCard } from "@/components/common/stat-card";
import { ErrorState, LoadingState } from "@/components/common/state-views";
import { buttonVariants } from "@/components/ui/button";
import type { OverviewStatsDto } from "@/features/dashboard/schemas";
import { api } from "@/lib/api-client";
import { formatDateTime, formatPercent } from "@/lib/format";

export function DashboardView() {
  const query = useQuery({
    queryKey: ["events", "overview"],
    queryFn: ({ signal }) => api.get<OverviewStatsDto>("/api/stats/overview", undefined, signal),
    refetchInterval: 10_000,
  });
  const stats = query.data;

  return (
    <>
      <PageHeader title="Tableau de bord" description="Mis à jour toutes les 10 secondes." />
      {query.isLoading ? (
        <LoadingState lines={4} />
      ) : !stats ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <div className="space-y-4">
          <section aria-label="Totaux" className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Événements" value={stats.eventsCount} />
            <StatCard label="Participants" value={stats.participantsCount} />
            <StatCard label="Scans" value={stats.scansCount} />
          </section>

          <DataTable
            columns={[
              {
                key: "event",
                header: "Événement",
                className: "whitespace-normal",
                cell: (event) => (
                  <div className="min-w-0 break-words">
                    <Link
                      href={`/events/${event.eventId}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {event.eventName}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {formatDateTime(event.startsAt)}
                    </p>
                  </div>
                ),
              },
              {
                key: "presence",
                header: "Présents",
                className: "w-px tabular-nums",
                cell: (event) => `${event.scanned} / ${event.registered}`,
              },
              {
                key: "rate",
                header: "Taux",
                className: "w-24 sm:w-48",
                cell: (event) => (
                  <div className="space-y-1">
                    <p className="text-sm tabular-nums">{formatPercent(event.rate)}</p>
                    <RateBar rate={event.rate} label={`Présence : ${event.eventName}`} />
                  </div>
                ),
              },
            ]}
            // L'API classe du plus ancien au plus récent : ici le plus récent d'abord.
            rows={[...stats.events].reverse()}
            getRowId={(event) => event.eventId}
            error={query.error}
            onRetry={() => query.refetch()}
            emptyTitle="Aucun événement"
            emptyAction={
              <Link href="/events" className={buttonVariants()}>
                Créer un événement
              </Link>
            }
          />
        </div>
      )}
    </>
  );
}
