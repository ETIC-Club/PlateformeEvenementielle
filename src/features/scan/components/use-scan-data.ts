// Requêtes partagées par les pages de scan. Que des routes ouvertes aux agents.
import { useQuery } from "@tanstack/react-query";

import type { EventListItemDto } from "@/features/events/schemas";
import type { ScanSessionListItemDto } from "@/features/scan-sessions/schemas";
import { api } from "@/lib/api-client";

/** Les événements, le plus proche d'abord (le jour J : l'événement du jour). */
export function useScanEvents() {
  return useQuery({
    queryKey: ["events", "list", "scan"],
    queryFn: async ({ signal }) => {
      const { items } = await api.getPage<EventListItemDto>(
        "/api/events",
        { pageSize: 100 },
        signal,
      );
      const now = Date.now();
      const distance = (event: EventListItemDto) => Math.abs(Date.parse(event.startsAt) - now);
      return [...items].sort((a, b) => distance(a) - distance(b));
    },
  });
}

/** Sessions d'un événement avec leur avancement, rafraîchies toutes les 10 s. */
export function useEventSessions(eventId: string) {
  return useQuery({
    queryKey: ["events", eventId, "sessions"],
    queryFn: ({ signal }) =>
      api.get<ScanSessionListItemDto[]>(`/api/events/${eventId}/scan-sessions`, undefined, signal),
    refetchInterval: 10_000,
  });
}
