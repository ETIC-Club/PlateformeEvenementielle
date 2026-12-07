// Accès base de données de la feature "scan" (Drizzle).
// Seul fichier autorisé à importer `@/db/client`. Pas de règle métier ici : uniquement des requêtes.
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { db } from "@/db/client";
import { participants, scans, users } from "@/db/schema";
import type { ListScansQuery, ListSessionParticipantsQuery } from "@/features/scan/schemas";
import { toLimitOffset } from "@/lib/pagination";

/** Champs du participant renvoyés par les écrans de scan (jamais le `qrToken`). */
const participantSummaryColumns = {
  id: participants.id,
  firstName: participants.firstName,
  lastName: participants.lastName,
  email: participants.email,
  organization: participants.organization,
  jobTitle: participants.jobTitle,
};

/** Agent ayant scanné : `null` après un LEFT JOIN si le compte a été supprimé (ou pas de scan). */
const scannerColumns = { id: users.id, name: users.name };

/** Échappe `%`, `_` et `\` pour qu'ils soient cherchés tels quels dans un ILIKE. */
function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

/** Recherche sur prénom, nom, « prénom nom » et email du participant. */
function participantSearch(q: string | undefined): SQL | undefined {
  if (!q) return undefined;
  const pattern = `%${escapeLike(q)}%`;
  return or(
    ilike(participants.firstName, pattern),
    ilike(participants.lastName, pattern),
    ilike(sql`${participants.firstName} || ' ' || ${participants.lastName}`, pattern),
    ilike(participants.email, pattern),
  );
}

/** Participant (quel que soit son événement) dont le QR contient ce token. */
export async function findParticipantByQrToken(token: string) {
  const [participant] = await db
    .select({ ...participantSummaryColumns, eventId: participants.eventId })
    .from(participants)
    .where(eq(participants.qrToken, token))
    .limit(1);
  return participant;
}

/**
 * Enregistre le scan. Renvoie la ligne créée, ou `undefined` si le participant est déjà scanné
 * dans cette session (contrainte unique `(session_id, participant_id)` : sûr face aux scans simultanés).
 */
export async function insertScanIfAbsent(
  sessionId: string,
  participantId: string,
  scannedBy: string,
) {
  const [scan] = await db
    .insert(scans)
    .values({ sessionId, participantId, scannedBy })
    .onConflictDoNothing({ target: [scans.sessionId, scans.participantId] })
    .returning({ id: scans.id, scannedAt: scans.scannedAt });
  return scan;
}

/** Scan existant d'un participant dans une session, avec l'agent qui l'a fait. */
export async function findScanOfParticipant(sessionId: string, participantId: string) {
  const [scan] = await db
    .select({ id: scans.id, scannedAt: scans.scannedAt, scannedBy: scannerColumns })
    .from(scans)
    .leftJoin(users, eq(users.id, scans.scannedBy))
    .where(and(eq(scans.sessionId, sessionId), eq(scans.participantId, participantId)))
    .limit(1);
  return scan;
}

/** Page de l'historique d'une session (filtres `q` et `scannedBy`) et le total. */
export async function findScansOfSession(sessionId: string, query: ListScansQuery) {
  const where = and(
    eq(scans.sessionId, sessionId),
    query.scannedBy ? eq(scans.scannedBy, query.scannedBy) : undefined,
    participantSearch(query.q),
  );
  const direction = query.order === "asc" ? asc : desc;
  const { limit, offset } = toLimitOffset(query);

  const [items, [totalRow]] = await Promise.all([
    db
      .select({
        id: scans.id,
        scannedAt: scans.scannedAt,
        participant: participantSummaryColumns,
        scannedBy: scannerColumns,
      })
      .from(scans)
      .innerJoin(participants, eq(participants.id, scans.participantId))
      .leftJoin(users, eq(users.id, scans.scannedBy))
      .where(where)
      // `id` en dernier critère : ordre stable entre les pages quand deux heures sont égales.
      .orderBy(direction(scans.scannedAt), direction(scans.id))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(scans)
      .innerJoin(participants, eq(participants.id, scans.participantId))
      .where(where),
  ]);

  return { items, total: totalRow?.total ?? 0 };
}

/**
 * Page des participants d'un événement avec leur état dans la session (LEFT JOIN sur ses scans),
 * filtrée par statut et `q`, triée par nom puis prénom, et le total.
 */
export async function findParticipantsOfSession(
  sessionId: string,
  eventId: string,
  query: ListSessionParticipantsQuery,
) {
  const scanJoin = and(eq(scans.participantId, participants.id), eq(scans.sessionId, sessionId));
  const statusFilter = {
    all: undefined,
    scanned: isNotNull(scans.id),
    not_scanned: isNull(scans.id),
  }[query.status];
  const where = and(eq(participants.eventId, eventId), statusFilter, participantSearch(query.q));
  const { limit, offset } = toLimitOffset(query);

  const [items, [totalRow]] = await Promise.all([
    db
      .select({
        participant: participantSummaryColumns,
        scanId: scans.id,
        scannedAt: scans.scannedAt,
        scannedBy: scannerColumns,
      })
      .from(participants)
      .leftJoin(scans, scanJoin)
      .leftJoin(users, eq(users.id, scans.scannedBy))
      .where(where)
      .orderBy(asc(participants.lastName), asc(participants.firstName), asc(participants.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(participants).leftJoin(scans, scanJoin).where(where),
  ]);

  return { items, total: totalRow?.total ?? 0 };
}
