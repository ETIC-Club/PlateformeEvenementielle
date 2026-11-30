// Accès base de données de la feature « participants ».
import { and, asc, count, desc, eq, ilike, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { events, participants } from "@/db/schema";
import type { ListParticipantsQuery } from "./schemas";

export async function eventExists(eventId: string) {
  return Boolean(await db.query.events.findFirst({ columns: { id: true }, where: eq(events.id, eventId) }));
}

function filters(eventId: string, query: Pick<ListParticipantsQuery, "q" | "organization">) {
  return and(
    eq(participants.eventId, eventId),
    query.organization ? ilike(participants.organization, query.organization) : undefined,
    query.q
      ? sql`(${participants.firstName} ILIKE ${`%${query.q}%`} OR ${participants.lastName} ILIKE ${`%${query.q}%`} OR ${participants.email} ILIKE ${`%${query.q}%`} OR ${participants.organization} ILIKE ${`%${query.q}%`})`
      : undefined,
  );
}

export async function listEventParticipants(eventId: string, query: ListParticipantsQuery) {
  const where = filters(eventId, query);
  const orderColumn = { lastName: participants.lastName, firstName: participants.firstName, createdAt: participants.createdAt }[query.sort];
  const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(participants).where(where);
  const rows = await db.select().from(participants).where(where)
    .orderBy(query.order === "asc" ? asc(orderColumn) : desc(orderColumn))
    .limit(query.pageSize).offset((query.page - 1) * query.pageSize);
  return { rows, total };
}

export async function getParticipant(id: string) {
  return db.query.participants.findFirst({ where: eq(participants.id, id) });
}

export async function createParticipant(eventId: string, input: Omit<typeof participants.$inferInsert, "eventId" | "qrToken">) {
  const [row] = await db.insert(participants).values({ ...input, eventId }).returning();
  return row;
}

export async function updateParticipant(id: string, input: Partial<typeof participants.$inferInsert>) {
  const [row] = await db.update(participants).set(input).where(eq(participants.id, id)).returning();
  return row;
}

export async function deleteParticipant(id: string) {
  const [row] = await db.delete(participants).where(eq(participants.id, id)).returning({ id: participants.id });
  return row;
}

export async function findEventEmails(eventId: string, emails: string[]) {
  if (!emails.length) return [];
  return db.select({ email: participants.email }).from(participants).where(
    and(eq(participants.eventId, eventId), sql`lower(${participants.email}) IN (${sql.join(emails.map((email) => sql`${email.toLowerCase()}`), sql`, `)})`),
  );
}

export async function createParticipants(eventId: string, rows: Array<Omit<typeof participants.$inferInsert, "eventId" | "qrToken">>) {
  if (!rows.length) return [];
  return db.insert(participants).values(rows.map((row) => ({ ...row, eventId }))).returning();
}
