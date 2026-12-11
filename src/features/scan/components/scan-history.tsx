"use client";

// Onglet « Historique » : les scans de la session, du plus récent au plus ancien (toutes les 5 s).
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { DataTable } from "@/components/common/data-table";
import { formatScanTime } from "@/features/scan/components/format-scan-time";
import type { ScanHistoryItemDto } from "@/features/scan/schemas";
import { api } from "@/lib/api-client";

export function ScanHistory({ sessionId }: { sessionId: string }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["scan-sessions", sessionId, "scans", { page }],
    queryFn: ({ signal }) =>
      api.getPage<ScanHistoryItemDto>(`/api/scan-sessions/${sessionId}/scans`, { page }, signal),
    placeholderData: keepPreviousData,
    refetchInterval: 5000,
  });

  return (
    <DataTable
      columns={[
        {
          key: "participant",
          header: "Participant",
          className: "whitespace-normal",
          cell: ({ participant, scannedBy }) => (
            <div className="min-w-0 break-words">
              <p className="font-medium">
                {participant.lastName} {participant.firstName}
              </p>
              <p className="text-muted-foreground text-xs">
                {[participant.organization, scannedBy && `par ${scannedBy.name}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          ),
        },
        {
          key: "time",
          header: "Heure",
          className: "w-px tabular-nums",
          cell: (scan) => formatScanTime(scan.scannedAt),
        },
      ]}
      rows={query.data?.items}
      meta={query.data?.meta}
      getRowId={(scan) => scan.id}
      onPageChange={setPage}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={() => query.refetch()}
      emptyTitle="Aucun scan pour l'instant"
    />
  );
}
