// Accès base de données de la feature "dashboard" (Drizzle).
// Seul fichier autorisé à importer `@/db/client`. Pas de règle métier ici : uniquement des requêtes.
import { asc, countDistinct, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { events, participants, scanSessions, scans } from "@/db/schema";

/** Inscrits et scannés (participants distincts scannés dans au moins une session) d'un événement. */
export async function countEventAttendance(eventId: string) {
  const [registered, scannedRows] = await Promise.all([
    db.$count(participants, eq(participants.eventId, eventId)),
    db
      .select({ scanned: countDistinct(scans.participantId) })
      .from(scans)
      .innerJoin(scanSessions, eq(scanSessions.id, scans.sessionId))
      .where(eq(scanSessions.eventId, eventId)),
  ]);
  // Un agrégat sans GROUP BY renvoie toujours une ligne.
  return { registered, scanned: scannedRows[0]?.scanned ?? 0 };
}

/** Tous les événements (par date de début) avec leurs inscrits et scannés. */
export async function findEventsAttendance() {
  return db
    .select({
      id: events.id,
      name: events.name,
      startsAt: events.startsAt,
      registered: db.$count(participants, eq(participants.eventId, events.id)),
      scanned: sql<number>`(${db
        .select({ count: countDistinct(scans.participantId) })
        .from(scans)
        .innerJoin(scanSessions, eq(scanSessions.id, scans.sessionId))
        .where(eq(scanSessions.eventId, events.id))})`.mapWith(Number),
    })
    .from(events)
    .orderBy(asc(events.startsAt), asc(events.id));
}

export async function countAllParticipants() {
  return db.$count(participants);
}

export async function countAllScans() {
  return db.$count(scans);
}
