"use client";

// Écran d'une session (/scan/[sessionId]) : caméra et résultat, historique, présences.
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState, ErrorState, LoadingState } from "@/components/common/state-views";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScanHistory } from "@/features/scan/components/scan-history";
import { ScannerPanel } from "@/features/scan/components/scanner-panel";
import { SessionParticipants } from "@/features/scan/components/session-participants";
import { useEventSessions, useScanEvents } from "@/features/scan/components/use-scan-data";
import type { ScanSessionDto } from "@/features/scan-sessions/schemas";
import { api, ApiError } from "@/lib/api-client";
import { SCAN_SESSION_TYPE_LABELS } from "@/lib/constants";

export function ScanSessionView({ sessionId }: { sessionId: string }) {
  const query = useQuery({
    queryKey: ["scan-sessions", sessionId],
    queryFn: ({ signal }) =>
      api.get<ScanSessionDto>(`/api/scan-sessions/${sessionId}`, undefined, signal),
    refetchInterval: 10_000, // la session peut être fermée pendant qu'on scanne
  });
  const status = query.error instanceof ApiError ? query.error.status : undefined;
  const session = status === 404 || status === 400 ? undefined : query.data;

  return (
    <div className="mx-auto w-full max-w-xl">
      <Link
        href="/scan"
        className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        Sessions
      </Link>

      {session ? (
        <>
          <SessionHeader session={session} />
          <Tabs defaultValue="scanner">
            <TabsList className="mb-2 w-full">
              <TabsTrigger value="scanner">Scanner</TabsTrigger>
              <TabsTrigger value="history">Historique</TabsTrigger>
              <TabsTrigger value="participants">Participants</TabsTrigger>
            </TabsList>
            {/* Un onglet masqué n'est pas monté : la caméra s'arrête en changeant d'onglet. */}
            <TabsContent value="scanner">
              <ScannerPanel session={session} />
            </TabsContent>
            <TabsContent value="history">
              <ScanHistory sessionId={session.id} />
            </TabsContent>
            <TabsContent value="participants">
              <SessionParticipants sessionId={session.id} />
            </TabsContent>
          </Tabs>
        </>
      ) : status === 404 || status === 400 ? (
        <EmptyState title="Session introuvable" description="Elle a peut-être été supprimée." />
      ) : query.isLoading ? (
        <LoadingState />
      ) : (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      )}
    </div>
  );
}

function SessionHeader({ session }: { session: ScanSessionDto }) {
  const event = useScanEvents().data?.find(({ id }) => id === session.eventId);
  const counts = useEventSessions(session.eventId).data?.find(({ id }) => id === session.id);
  const details = [
    event?.name,
    SCAN_SESSION_TYPE_LABELS[session.type],
    counts && `${counts.scannedCount} / ${counts.registeredCount} scannés`,
  ];

  // En-tête plus serré que `PageHeader` : sur téléphone, la caméra et le résultat doivent tenir.
  return (
    <div className="mb-3">
      <h1 className="text-xl font-semibold break-words">{session.name}</h1>
      <p className="text-muted-foreground text-sm">{details.filter(Boolean).join(" · ")}</p>
    </div>
  );
}
