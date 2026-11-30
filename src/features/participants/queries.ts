// Accès base de données de la feature "participants" (Drizzle).
// Seul fichier autorisé à importer `@/db/client`. Pas de règle métier ici : uniquement des requêtes.
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";

import { db } from "@/db/client";
import { participants, type NewParticipant } from "@/db/schema";
import type { ListParticipantsQuery } from "@/features/participants/schemas";
import { toLimitOffset } from "@/lib/pagination";

const SORT_COLUMNS = {
  lastName: participants.lastName,
  firstName: participants.firstName,
  createdAt: participants.createdAt,
} as const;

/** Échappe `%`, `_` et `\` pour qu'ils soient cherchés tels quels dans un ILIKE. */
function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

/** Page de participants d'un événement (recherche, filtre organisation, tri, pagination) et le total. */
export async function findParticipants(eventId: string, query: ListParticipantsQuery) {
  const pattern = query.q ? `%${escapeLike(query.q)}%` : undefined;
  const where = and(
    eq(participants.eventId, eventId),
    // Sans joker : organisation exacte, sans tenir compte de la casse.
    query.organization
      ? ilike(participants.organization, escapeLike(query.organization))
      : undefined,
    pattern
      ? or(
          ilike(participants.firstName, pattern),
          ilike(participants.lastName, pattern),
          ilike(participants.email, pattern),
          ilike(participants.organization, pattern),
        )
      : undefined,
  );
  const direction = query.order === "asc" ? asc : desc;
  const { limit, offset } = toLimitOffset(query);

  const [items, total] = await Promise.all([
    db
      .select()
      .from(participants)
      .where(where)
      // `id` en dernier critère : ordre stable entre les pages quand deux valeurs sont égales.
      .orderBy(direction(SORT_COLUMNS[query.sort]), direction(participants.id))
      .limit(limit)
      .offset(offset),
    db.$count(participants, where),
  ]);

  return { items, total };
}

/** Tous les participants d'un événement, triés par nom puis prénom (QR en ZIP, export, badges). */
export async function findAllParticipantsByEventId(eventId: string) {
  return db
    .select()
    .from(participants)
    .where(eq(participants.eventId, eventId))
    .orderBy(asc(participants.lastName), asc(participants.firstName), asc(participants.id));
}

export async function findParticipantById(id: string) {
  const [participant] = await db
    .select()
    .from(participants)
    .where(eq(participants.id, id))
    .limit(1);
  return participant;
}

export async function insertParticipant(values: NewParticipant) {
  const [participant] = await db.insert(participants).values(values).returning();
  return participant!;
}

/** Renvoie le participant modifié, ou `undefined` s'il n'existe pas. */
export async function updateParticipantById(id: string, values: Partial<NewParticipant>) {
  const [participant] = await db
    .update(participants)
    .set(values)
    .where(eq(participants.id, id))
    .returning();
  return participant;
}

/** Renvoie `true` si une ligne a été supprimée (ses scans partent en cascade). */
export async function deleteParticipantById(id: string) {
  const deleted = await db
    .delete(participants)
    .where(eq(participants.id, id))
    .returning({ id: participants.id });
  return deleted.length > 0;
}
