"use client";

// Onglet « Participants » : qui est passé dans cette session et qui manque (toutes les 5 s).
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SearchIcon } from "lucide-react";
import { useState } from "react";

import { DataTable } from "@/components/common/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatScanTime } from "@/features/scan/components/format-scan-time";
import type { SCAN_STATUS_FILTERS, SessionParticipantDto } from "@/features/scan/schemas";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api } from "@/lib/api-client";

type StatusFilter = (typeof SCAN_STATUS_FILTERS)[number];

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Tous" },
  { value: "scanned", label: "Scannés" },
  { value: "not_scanned", label: "Non scannés" },
];

export function SessionParticipants({ sessionId }: { sessionId: string }) {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());
  const query = useQuery({
    queryKey: ["scan-sessions", sessionId, "participants", { status, page, q }],
    queryFn: ({ signal }) =>
      api.getPage<SessionParticipantDto>(
        `/api/scan-sessions/${sessionId}/participants`,
        { status, page, q },
        signal,
      ),
    placeholderData: keepPreviousData,
    refetchInterval: 5000,
  });

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Filtrer par présence" className="flex flex-wrap gap-1">
        {FILTERS.map(({ value, label }) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={status === value ? "default" : "outline"}
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="relative">
        <SearchIcon
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
        />
        <Input
          type="search"
          aria-label="Rechercher un participant"
          placeholder="Nom, email, organisation…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="pl-8"
        />
      </div>
      <DataTable
        columns={[
          {
            key: "participant",
            header: "Participant",
            className: "whitespace-normal",
            cell: ({ participant }) => (
              <div className="min-w-0 break-words">
                <p className="font-medium">
                  {participant.lastName} {participant.firstName}
                </p>
                <p className="text-muted-foreground text-xs">{participant.organization}</p>
              </div>
            ),
          },
          {
            key: "status",
            header: "Passage",
            className: "w-px",
            cell: ({ scannedAt }) =>
              scannedAt ? (
                <Badge variant="secondary" className="bg-green-100 text-green-900 tabular-nums">
                  {formatScanTime(scannedAt)}
                </Badge>
              ) : (
                <span className="text-muted-foreground">Pas encore</span>
              ),
          },
        ]}
        rows={query.data?.items}
        meta={query.data?.meta}
        getRowId={({ participant }) => participant.id}
        onPageChange={setPage}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        emptyTitle="Aucun participant"
      />
    </div>
  );
}
