// Logique métier de la feature « participants ».
import { ConflictError, NotFoundError } from "@/lib/errors";
import { buildMeta } from "@/lib/pagination";
import * as queries from "./queries";
import type { CreateParticipantInput, ListParticipantsQuery, UpdateParticipantInput } from "./schemas";

function isUniqueViolation(error: unknown): boolean {
  let current = error;
  while (typeof current === "object" && current !== null) {
    if ("code" in current && (current as { code?: string }).code === "23505") return true;
    current = "cause" in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return false;
}

export async function listParticipants(eventId: string, query: ListParticipantsQuery) {
  if (!(await queries.eventExists(eventId))) throw new NotFoundError("Événement introuvable");
  const { rows, total } = await queries.listEventParticipants(eventId, query);
  return { rows, meta: buildMeta(query, total) };
}

export async function addParticipant(eventId: string, input: CreateParticipantInput) {
  if (!(await queries.eventExists(eventId))) throw new NotFoundError("Événement introuvable");
  try {
    return await queries.createParticipant(eventId, {
      ...input,
      email: input.email.toLowerCase(),
      phone: input.phone || null,
      organization: input.organization || null,
      jobTitle: input.jobTitle || null,
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("Cette adresse e-mail est déjà inscrite à l’événement");
    throw error;
  }
}

export async function requireParticipant(id: string) {
  const participant = await queries.getParticipant(id);
  if (!participant) throw new NotFoundError("Participant introuvable");
  return participant;
}

export async function editParticipant(id: string, input: UpdateParticipantInput) {
  await requireParticipant(id);
  try {
    const updated = await queries.updateParticipant(id, {
      ...input,
      ...(input.email ? { email: input.email.toLowerCase() } : {}),
      ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
      ...(input.organization !== undefined ? { organization: input.organization || null } : {}),
      ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle || null } : {}),
    });
    if (!updated) throw new NotFoundError("Participant introuvable");
    return updated;
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("Cette adresse e-mail est déjà inscrite à l’événement");
    throw error;
  }
}

export async function removeParticipant(id: string) {
  const deleted = await queries.deleteParticipant(id);
  if (!deleted) throw new NotFoundError("Participant introuvable");
}

export async function importParticipants(eventId: string, rows: Array<{ row: number; data: CreateParticipantInput }>, errors: Array<{ row: number; field: "firstName" | "lastName" | "email" | "phone" | "organization" | "jobTitle" | null; message: string }>, totalRows: number, dryRun: boolean) {
  if (!(await queries.eventExists(eventId))) throw new NotFoundError("Événement introuvable");
  const existing = new Set((await queries.findEventEmails(eventId, rows.map(({ data }) => data.email))).map(({ email }) => email.toLowerCase()));
  const seen = new Set<string>();
  const duplicates: Array<{ row: number; email: string; reason: "in_file" | "already_registered" }> = [];
  const valid: CreateParticipantInput[] = [];
  for (const { row, data } of rows) {
    const email = data.email.toLowerCase();
    if (seen.has(email)) duplicates.push({ row, email, reason: "in_file" });
    else if (existing.has(email)) duplicates.push({ row, email, reason: "already_registered" });
    else { seen.add(email); valid.push(data); }
  }
  if (!dryRun && valid.length) {
    try {
      await queries.createParticipants(eventId, valid.map((data) => ({
        ...data,
        email: data.email.toLowerCase(),
        phone: data.phone || null,
        organization: data.organization || null,
        jobTitle: data.jobTitle || null,
      })));
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError("L’inscription a changé pendant l’import. Relancez l’import pour actualiser le rapport.");
      throw error;
    }
  }
  return { dryRun, totalRows, validRows: valid.length, duplicates, errors };
}
