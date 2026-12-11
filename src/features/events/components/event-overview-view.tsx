"use client";

// Onglet « Aperçu » : chiffres de présence (rafraîchis toutes les 10 s) et informations.
import { useQuery } from "@tanstack/react-query";
import { PencilIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { RateBar, StatCard } from "@/components/common/stat-card";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/state-views";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { EventStatsDto } from "@/features/dashboard/schemas";
import { DeleteEventDialog } from "@/features/events/components/delete-event-dialog";
import { EventFormDialog } from "@/features/events/components/event-form-dialog";
import type { EventDto } from "@/features/events/schemas";
import { api } from "@/lib/api-client";
import { SCAN_SESSION_TYPE_LABELS } from "@/lib/constants";
import { formatDateTime, formatPercent } from "@/lib/format";

export function EventOverviewView({ eventId }: { eventId: string }) {
  return (
    <div className="space-y-6">
      <Attendance eventId={eventId} />
      <Information eventId={eventId} />
    </div>
  );
}

function Attendance({ eventId }: { eventId: string }) {
  const query = useQuery({
    queryKey: ["events", eventId, "stats"],
    queryFn: ({ signal }) =>
      api.get<EventStatsDto>(`/api/events/${eventId}/stats`, undefined, signal),
    refetchInterval: 10_000,
  });

  if (query.isLoading) return <LoadingState lines={3} />;
  if (!query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const stats = query.data;

  return (
    <>
      <section aria-label="Présence" className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Inscrits" value={stats.registered} />
        <StatCard label="Présents (au moins un scan)" value={stats.scanned} />
        <StatCard label="Taux de présence" value={formatPercent(stats.rate)}>
          <RateBar rate={stats.rate} label="Taux de présence" />
        </StatCard>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Présence par session</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {stats.sessions.length === 0 ? (
            <EmptyState
              title="Aucune session de scan"
              description="Créez une session (entrée, repas, atelier…) pour pouvoir scanner."
              action={
                <Link href={`/events/${eventId}/sessions`} className={buttonVariants()}>
                  Sessions de scan
                </Link>
              }
            />
          ) : (
            <ul className="divide-y">
              {stats.sessions.map((session) => (
                <li key={session.sessionId} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-medium">
                      {session.name}
                      <Badge variant="secondary">{SCAN_SESSION_TYPE_LABELS[session.type]}</Badge>
                    </p>
                    <p className="text-muted-foreground text-sm tabular-nums">
                      {session.scanned} / {session.registered} · {formatPercent(session.rate)}
                    </p>
                  </div>
                  <RateBar rate={session.rate} label={`Présence : ${session.name}`} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Information({ eventId }: { eventId: string }) {
  const router = useRouter();
  // Même clé que l'en-tête : une seule requête, partagée.
  const { data: event } = useQuery({
    queryKey: ["events", eventId],
    queryFn: ({ signal }) => api.get<EventDto>(`/api/events/${eventId}`, undefined, signal),
  });
  if (!event) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Informations</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-muted-foreground">Date</dt>
          <dd>{formatDateTime(event.startsAt)}</dd>
          <dt className="text-muted-foreground">Lieu</dt>
          <dd>{event.location ?? "Non renseigné"}</dd>
          <dt className="text-muted-foreground">Description</dt>
          <dd className="break-words whitespace-pre-line">
            {event.description ?? "Aucune description"}
          </dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <EventFormDialog event={event} trigger={<Button variant="outline" />}>
            <PencilIcon aria-hidden />
            Modifier
          </EventFormDialog>
          <DeleteEventDialog
            event={event}
            trigger={<Button variant="destructive" />}
            onDeleted={() => router.replace("/events")}
          >
            <Trash2Icon aria-hidden />
            Supprimer l&apos;événement
          </DeleteEventDialog>
        </div>
      </CardContent>
    </Card>
  );
}
