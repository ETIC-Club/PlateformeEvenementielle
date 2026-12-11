"use client";

// Onglet « Participants » : liste paginée avec recherche, ajout, modification, suppression,
// import Excel et exports.
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { DownloadIcon, PencilIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DataTable } from "@/components/common/data-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ImportDialog } from "@/features/participants/components/import-dialog";
import { ParticipantFormDialog } from "@/features/participants/components/participant-form-dialog";
import type { ParticipantDto } from "@/features/participants/schemas";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api } from "@/lib/api-client";

export function ParticipantsView({ eventId }: { eventId: string }) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());

  const query = useQuery({
    queryKey: ["events", eventId, "participants", { page, q }],
    queryFn: ({ signal }) =>
      api.getPage<ParticipantDto>(`/api/events/${eventId}/participants`, { page, q }, signal),
    placeholderData: keepPreviousData,
  });

  async function remove(participant: ParticipantDto) {
    await api.delete(`/api/participants/${participant.id}`);
    await queryClient.invalidateQueries({ queryKey: ["events"] });
    toast.success("Participant supprimé");
  }

  const addButton = (
    <ParticipantFormDialog eventId={eventId} trigger={<Button />}>
      <PlusIcon aria-hidden />
      Ajouter
    </ParticipantFormDialog>
  );

  const exportUrl = `/api/events/${eventId}/participants/export`;
  const exportClass = buttonVariants({ variant: "outline" });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative w-full max-w-sm">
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
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {addButton}
          <ImportDialog eventId={eventId} />
          <a href={`${exportUrl}?format=xlsx`} className={exportClass}>
            <DownloadIcon aria-hidden />
            Exporter Excel
          </a>
          <a href={`${exportUrl}?format=csv`} className={exportClass}>
            <DownloadIcon aria-hidden />
            Exporter CSV
          </a>
        </div>
      </div>

      <DataTable
        columns={[
          {
            key: "name",
            header: "Nom",
            className: "whitespace-normal",
            cell: (participant) => (
              <div className="min-w-0">
                <p className="font-medium break-words">
                  {participant.lastName} {participant.firstName}
                </p>
                <p className="text-muted-foreground text-xs break-all sm:hidden">
                  {participant.email}
                </p>
              </div>
            ),
          },
          {
            key: "email",
            header: "Email",
            className: "hidden sm:table-cell whitespace-normal break-all",
            cell: (participant) => participant.email,
          },
          {
            key: "organization",
            header: "Organisation",
            className: "hidden md:table-cell whitespace-normal",
            cell: (participant) => participant.organization ?? "—",
          },
          {
            key: "jobTitle",
            header: "Fonction",
            className: "hidden xl:table-cell whitespace-normal",
            cell: (participant) => participant.jobTitle ?? "—",
          },
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            className: "w-px",
            cell: (participant) => {
              const name = `${participant.firstName} ${participant.lastName}`;
              return (
                <div className="flex justify-end">
                  <ParticipantFormDialog
                    eventId={eventId}
                    participant={participant}
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Modifier ${name}`} />
                    }
                  >
                    <PencilIcon aria-hidden />
                  </ParticipantFormDialog>
                  <ConfirmDialog
                    title={`Supprimer ${name} ?`}
                    description="Son QR code ne fonctionnera plus et ses scans seront effacés."
                    onConfirm={() => remove(participant)}
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Supprimer ${name}`} />
                    }
                  >
                    <Trash2Icon aria-hidden />
                  </ConfirmDialog>
                </div>
              );
            },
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
        emptyDescription={q ? undefined : "Ajoutez-les un par un ou importez votre fichier Excel."}
        emptyAction={q ? undefined : addButton}
      />
    </div>
  );
}
