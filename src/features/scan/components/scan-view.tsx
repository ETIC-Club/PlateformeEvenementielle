"use client";

// Page « Scan » (admin et agent) : l'événement le plus proche d'abord, puis ses sessions ouvertes.
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/state-views";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEventSessions, useScanEvents } from "@/features/scan/components/use-scan-data";
import { SCAN_SESSION_TYPE_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";

export function ScanView() {
  const events = useScanEvents();
  const selectId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Sans choix (ou si l'événement choisi a disparu) : le plus proche.
  const event = events.data?.find(({ id }) => id === selectedId) ?? events.data?.[0];
  const items = events.data?.map(({ id, name }) => ({ value: id, label: name })) ?? [];

  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader title="Scan" description="Choisissez le point de contrôle." />
      {events.isLoading ? (
        <LoadingState />
      ) : !events.data ? (
        <ErrorState error={events.error} onRetry={() => events.refetch()} />
      ) : !event ? (
        <EmptyState title="Aucun événement" />
      ) : (
        <div className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor={selectId}>Événement</Label>
            <Select items={items} value={event.id} onValueChange={setSelectedId}>
              <SelectTrigger id={selectId} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-sm">
              {[formatDateTime(event.startsAt), event.location].filter(Boolean).join(" · ")}
            </p>
          </div>
          <OpenSessions eventId={event.id} />
        </div>
      )}
    </div>
  );
}

function OpenSessions({ eventId }: { eventId: string }) {
  const query = useEventSessions(eventId);

  if (query.isLoading) return <LoadingState />;
  if (!query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const open = query.data.filter((session) => session.isActive);
  if (open.length === 0) {
    return (
      <EmptyState
        title="Aucune session ouverte"
        description="Un administrateur doit en créer ou en ouvrir une dans l'onglet « Sessions » de l'événement."
      />
    );
  }

  return (
    <ul className="space-y-3">
      {open.map((session) => (
        <li key={session.id}>
          <Link
            href={`/scan/${session.id}`}
            className="bg-card hover:bg-muted/50 focus-visible:ring-ring/50 flex items-center justify-between gap-3 rounded-xl border p-4 outline-none focus-visible:ring-3"
          >
            <span className="min-w-0">
              <span className="block text-base font-medium break-words">{session.name}</span>
              <span className="text-muted-foreground block text-sm">
                {SCAN_SESSION_TYPE_LABELS[session.type]}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="text-lg font-semibold tabular-nums">
                {session.scannedCount} / {session.registeredCount}
              </span>
              <ChevronRightIcon aria-hidden className="text-muted-foreground size-5" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
