// Logique métier de la feature "dashboard" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import {
  countAllParticipants,
  countAllScans,
  countEventAttendance,
  findEventsAttendance,
} from "@/features/dashboard/queries";
import type { EventStatsDto, OverviewStatsDto } from "@/features/dashboard/schemas";
import { getEvent } from "@/features/events/service";
import { listScanSessions } from "@/features/scan-sessions/service";

/** Taux entre 0 et 1 ; 0 si aucun inscrit. */
function rate(scanned: number, registered: number) {
  return registered === 0 ? 0 : Math.min(scanned / registered, 1);
}

/** Statistiques d'un événement et de chacune de ses sessions ; `NotFoundError` si l'événement n'existe pas. */
export async function getEventStats(eventId: string): Promise<EventStatsDto> {
  const event = await getEvent(eventId);
  const [{ registered, scanned }, sessions] = await Promise.all([
    countEventAttendance(eventId),
    listScanSessions(eventId),
  ]);
  return {
    eventId: event.id,
    eventName: event.name,
    registered,
    scanned,
    rate: rate(scanned, registered),
    sessions: sessions.map((session) => ({
      sessionId: session.id,
      name: session.name,
      type: session.type,
      registered: session.registeredCount,
      scanned: session.scannedCount,
      rate: rate(session.scannedCount, session.registeredCount),
    })),
  };
}

/** Totaux de la plateforme et avancement de chaque événement. */
export async function getOverviewStats(): Promise<OverviewStatsDto> {
  const [events, participantsCount, scansCount] = await Promise.all([
    findEventsAttendance(),
    countAllParticipants(),
    countAllScans(),
  ]);
  return {
    eventsCount: events.length,
    participantsCount,
    scansCount,
    events: events.map((event) => ({
      eventId: event.id,
      eventName: event.name,
      startsAt: event.startsAt.toISOString(),
      registered: event.registered,
      scanned: event.scanned,
      rate: rate(event.scanned, event.registered),
    })),
  };
}
