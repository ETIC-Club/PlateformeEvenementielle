"use client";

// Onglet « Sessions de scan » : une carte par point de contrôle (avancement rafraîchi toutes les
// 10 s, ouverture / fermeture, modification, suppression, lien vers le scan).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, PlusIcon, ScanLineIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { RateBar } from "@/components/common/stat-card";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/state-views";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { SessionFormDialog } from "@/features/scan-sessions/components/session-form-dialog";
import type { ScanSessionListItemDto } from "@/features/scan-sessions/schemas";
import { api, ApiError } from "@/lib/api-client";
import { SCAN_SESSION_TYPE_LABELS } from "@/lib/constants";

export function SessionsView({ eventId }: { eventId: string }) {
  const query = useQuery({
    queryKey: ["events", eventId, "sessions"],
    queryFn: ({ signal }) =>
      api.get<ScanSessionListItemDto[]>(`/api/events/${eventId}/scan-sessions`, undefined, signal),
    refetchInterval: 10_000,
  });

  const addButton = (
    <SessionFormDialog eventId={eventId} trigger={<Button />}>
      <PlusIcon aria-hidden />
      Nouvelle session
    </SessionFormDialog>
  );

  if (query.isLoading) return <LoadingState lines={3} />;
  if (!query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (query.data.length === 0) {
    return (
      <EmptyState
        title="Aucune session de scan"
        description="Créez un point de contrôle (entrée, repas, atelier…) pour pouvoir scanner."
        action={addButton}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          Une session fermée refuse les scans et garde son historique.
        </p>
        {addButton}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {query.data.map((session) => (
          <li key={session.id}>
            <SessionCard session={session} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function SessionCard({ session }: { session: ScanSessionListItemDto }) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: (isActive: boolean) => api.patch(`/api/scan-sessions/${session.id}`, { isActive }),
    onSuccess: async (_, isActive) => {
      await queryClient.invalidateQueries({ queryKey: ["events"] });
      toast.success(isActive ? "Session ouverte" : "Session fermée");
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue."),
  });
  // Pendant l'envoi, l'interrupteur montre déjà le nouvel état ; en cas d'erreur il revient.
  const isActive = toggle.isPending ? toggle.variables : session.isActive;
  const rate = session.registeredCount > 0 ? session.scannedCount / session.registeredCount : 0;

  async function remove() {
    await api.delete(`/api/scan-sessions/${session.id}`);
    await queryClient.invalidateQueries({ queryKey: ["events"] });
    toast.success("Session supprimée");
  }

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>
          <h2 className="break-words">{session.name}</h2>
        </CardTitle>
        <CardDescription>{SCAN_SESSION_TYPE_LABELS[session.type]}</CardDescription>
        <CardAction className="flex">
          <SessionFormDialog
            eventId={session.eventId}
            session={session}
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Modifier ${session.name}`} />
            }
          >
            <PencilIcon aria-hidden />
          </SessionFormDialog>
          <ConfirmDialog
            title={`Supprimer « ${session.name} » ?`}
            description="Son historique de scans sera effacé. Pour arrêter les scans sans rien perdre, fermez-la plutôt."
            onConfirm={remove}
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Supprimer ${session.name}`} />
            }
          >
            <Trash2Icon aria-hidden />
          </ConfirmDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-4">
        <div className="space-y-2">
          <p className="text-muted-foreground">
            <span className="text-foreground text-2xl font-semibold tabular-nums">
              {session.scannedCount}
            </span>{" "}
            / {session.registeredCount} scannés
          </p>
          <RateBar rate={rate} label={`Scannés : ${session.name}`} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <label className="flex items-center gap-2">
            <Switch
              checked={isActive}
              onCheckedChange={(checked) => toggle.mutate(checked)}
              disabled={toggle.isPending}
              aria-label={`Session « ${session.name} » ouverte`}
            />
            {isActive ? "Ouverte" : "Fermée"}
          </label>
          <Link
            href={`/scan/${session.id}`}
            className={buttonVariants({ variant: isActive ? "default" : "outline" })}
          >
            <ScanLineIcon aria-hidden />
            Scanner
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
