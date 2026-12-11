"use client";

// Tous les badges (PDF) et tous les QR (ZIP), puis un participant à la fois (retardataire…).
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DownloadIcon, FileTextIcon, Loader2Icon, QrCodeIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DataTable } from "@/components/common/data-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BADGES_BATCH_MAX } from "@/features/badges/schemas";
import type { ParticipantDto } from "@/features/participants/schemas";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api, ApiError } from "@/lib/api-client";

export function PrintPanel({ eventId }: { eventId: string }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());
  const [generating, setGenerating] = useState(false);
  const participantsUrl = `/api/events/${eventId}/participants`;
  const query = useQuery({
    queryKey: ["events", eventId, "participants", { page, q }],
    queryFn: ({ signal }) => api.getPage<ParticipantDto>(participantsUrl, { page, q }, signal),
    placeholderData: keepPreviousData,
  });
  // Connu seulement sans recherche en cours.
  const noParticipant = !q && query.data?.meta.total === 0;

  /** Au-delà de la limite d'un appel : plusieurs PDF de 200 badges. */
  async function downloadBadges() {
    setGenerating(true);
    try {
      let batches: (string[] | undefined)[] = [undefined]; // tous en un seul PDF
      const { meta } = await api.getPage<ParticipantDto>(participantsUrl, { pageSize: 1 });
      if (meta.total > BADGES_BATCH_MAX) {
        const ids = await listAllIds(participantsUrl);
        batches = Array.from({ length: Math.ceil(ids.length / 200) }, (_, i) =>
          ids.slice(i * 200, (i + 1) * 200),
        );
      }
      for (const [index, participantIds] of batches.entries()) {
        const { blob, filename } = await api.postForFile(`/api/events/${eventId}/badges`, {
          participantIds,
        });
        const suffix = batches.length > 1 ? `-${index + 1}.pdf` : ".pdf";
        saveBlob(blob, filename.replace(/\.pdf$/, suffix));
      }
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Tout l&apos;événement</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={downloadBadges} disabled={generating || noParticipant}>
              {generating ? (
                <Loader2Icon aria-hidden className="animate-spin" />
              ) : (
                <FileTextIcon aria-hidden />
              )}
              {generating ? "Génération…" : "Tous les badges (PDF)"}
            </Button>
            <a
              href={`/api/events/${eventId}/qr`}
              className={buttonVariants({ variant: "outline" })}
            >
              <DownloadIcon aria-hidden />
              Tous les QR (ZIP)
            </a>
          </div>
          <p className="text-muted-foreground text-sm">
            Un badge A6 par participant, avec la mise en page enregistrée. Pour imprimer sur A4,
            choisissez « 4 pages par feuille ».
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Un participant</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative max-w-sm">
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
                key: "name",
                header: "Participant",
                className: "whitespace-normal",
                cell: (participant) => (
                  <div className="min-w-0 break-words">
                    <p className="font-medium">
                      {participant.lastName} {participant.firstName}
                    </p>
                    <p className="text-muted-foreground text-xs">{participant.organization}</p>
                  </div>
                ),
              },
              {
                key: "actions",
                header: <span className="sr-only">Actions</span>,
                className: "w-px",
                cell: ({ id, firstName, lastName }) => (
                  <div className="flex justify-end gap-1">
                    <a
                      href={`/api/participants/${id}/qr?download=true`}
                      aria-label={`Télécharger le QR de ${firstName} ${lastName}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <QrCodeIcon aria-hidden />
                      QR
                    </a>
                    <a
                      href={`/api/participants/${id}/badge`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Ouvrir le badge de ${firstName} ${lastName}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <FileTextIcon aria-hidden />
                      Badge
                    </a>
                  </div>
                ),
              },
            ]}
            rows={query.data?.items}
            meta={query.data?.meta}
            getRowId={(participant) => participant.id}
            onPageChange={setPage}
            isLoading={query.isLoading}
            error={query.error}
            onRetry={() => query.refetch()}
            emptyTitle={q ? `Aucun participant ne correspond à « ${q} »` : "Aucun participant"}
            emptyDescription={q ? undefined : "Ajoutez-les dans l'onglet « Participants »."}
          />
        </CardContent>
      </Card>
    </div>
  );
}

async function listAllIds(url: string) {
  const ids: string[] = [];
  for (let page = 1, totalPages = 1; page <= totalPages; page++) {
    const { items, meta } = await api.getPage<ParticipantDto>(url, { page, pageSize: 100 });
    ids.push(...items.map((participant) => participant.id));
    totalPages = meta.totalPages;
  }
  return ids;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
