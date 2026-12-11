"use client";

// Page « Événements » : liste paginée avec recherche, création et suppression.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { DataTable } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DeleteEventDialog } from "@/features/events/components/delete-event-dialog";
import { EventFormDialog } from "@/features/events/components/event-form-dialog";
import type { EventListItemDto } from "@/features/events/schemas";
import { api } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";

export function EventsView() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    // On attend 300 ms après la dernière frappe avant de chercher.
    const timer = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useQuery({
    queryKey: ["events", "list", { page, q }],
    queryFn: ({ signal }) => api.getPage<EventListItemDto>("/api/events", { page, q }, signal),
    placeholderData: keepPreviousData,
  });

  const createButton = (
    <EventFormDialog trigger={<Button />}>
      <PlusIcon aria-hidden />
      Nouvel événement
    </EventFormDialog>
  );

  return (
    <>
      <PageHeader title="Événements" actions={createButton} />
      <div className="relative mb-4 max-w-sm">
        <SearchIcon
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
        />
        <Input
          type="search"
          aria-label="Rechercher un événement"
          placeholder="Rechercher un événement…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-8"
        />
      </div>
      <DataTable
        columns={[
          {
            key: "name",
            header: "Événement",
            className: "whitespace-normal",
            cell: (event) => (
              <div className="min-w-0">
                <Link
                  href={`/events/${event.id}`}
                  className="font-medium break-words underline-offset-4 hover:underline"
                >
                  {event.name}
                </Link>
                <p className="text-muted-foreground text-xs">
                  <span className="sm:hidden">{formatDateTime(event.startsAt)}</span>
                  {event.location && <span className="hidden sm:inline">{event.location}</span>}
                </p>
              </div>
            ),
          },
          {
            key: "startsAt",
            header: "Date",
            className: "hidden sm:table-cell",
            cell: (event) => formatDateTime(event.startsAt),
          },
          {
            key: "participants",
            header: "Inscrits",
            className: "text-right tabular-nums",
            cell: (event) => event.participantsCount,
          },
          {
            key: "sessions",
            header: "Sessions",
            className: "hidden text-right tabular-nums md:table-cell",
            cell: (event) => event.sessionsCount,
          },
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            className: "w-px",
            cell: (event) => (
              <DeleteEventDialog
                event={event}
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Supprimer ${event.name}`} />
                }
              >
                <Trash2Icon aria-hidden />
              </DeleteEventDialog>
            ),
          },
        ]}
        rows={query.data?.items}
        meta={query.data?.meta}
        getRowId={(event) => event.id}
        onPageChange={setPage}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        emptyTitle={q ? `Aucun événement ne correspond à « ${q} »` : "Aucun événement"}
        emptyDescription={q ? undefined : "Créez votre premier événement pour commencer."}
        emptyAction={q ? undefined : createButton}
      />
    </>
  );
}
