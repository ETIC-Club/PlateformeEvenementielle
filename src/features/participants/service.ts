// Logique métier de la feature "participants" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import type { Participant } from "@/db/schema";
import { getEvent } from "@/features/events/service";
import {
  deleteParticipantById,
  findAllParticipantsByEventId,
  findParticipantById,
  findParticipants,
  insertParticipant,
  updateParticipantById,
} from "@/features/participants/queries";
import type {
  CreateParticipantInput,
  ListParticipantsQuery,
  ParticipantDto,
  UpdateParticipantInput,
} from "@/features/participants/schemas";
import { isUniqueViolation } from "@/lib/db-errors";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { buildMeta, type Paginated } from "@/lib/pagination";

const NOT_FOUND_MESSAGE = "Participant introuvable";
const EMAIL_TAKEN_MESSAGE = "Cette adresse email est déjà inscrite à cet événement";

function toParticipantDto(participant: Participant): ParticipantDto {
  return {
    id: participant.id,
    eventId: participant.eventId,
    firstName: participant.firstName,
    lastName: participant.lastName,
    email: participant.email,
    phone: participant.phone,
    organization: participant.organization,
    jobTitle: participant.jobTitle,
    qrToken: participant.qrToken,
    createdAt: participant.createdAt.toISOString(),
    updatedAt: participant.updatedAt.toISOString(),
  };
}

/** "" ou `null` deviennent `null` (champ vidé) ; `undefined` reste `undefined` (champ non modifié). */
function emptyToNull(value: string | null | undefined) {
  return value === undefined ? undefined : value || null;
}

/** Convertit un doublon d'email (index unique `event_id, lower(email)`) en 409. */
async function withEmailConflict<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(EMAIL_TAKEN_MESSAGE);
    throw error;
  }
}

/** Page de participants d'un événement ; `NotFoundError` si l'événement n'existe pas. */
export async function listParticipants(
  eventId: string,
  query: ListParticipantsQuery,
): Promise<Paginated<ParticipantDto>> {
  await getEvent(eventId);
  const { items, total } = await findParticipants(eventId, query);
  return { items: items.map(toParticipantDto), meta: buildMeta(query, total) };
}

/**
 * Tous les participants d'un événement, triés par nom puis prénom ; `NotFoundError` si
 * l'événement n'existe pas. Pour les autres features : QR en ZIP, export, badges en lot.
 */
export async function listAllParticipantsOfEvent(eventId: string): Promise<ParticipantDto[]> {
  await getEvent(eventId);
  const participants = await findAllParticipantsByEventId(eventId);
  return participants.map(toParticipantDto);
}

/** Lit un participant ; lance `NotFoundError` s'il n'existe pas. Utilisable par les autres features. */
export async function getParticipantById(id: string): Promise<ParticipantDto> {
  const participant = await findParticipantById(id);
  if (!participant) throw new NotFoundError(NOT_FOUND_MESSAGE);
  return toParticipantDto(participant);
}

/** L'email arrive déjà en minuscules (`emailSchema`) ; le `qrToken` est généré par la base. */
export async function createParticipant(
  eventId: string,
  input: CreateParticipantInput,
): Promise<ParticipantDto> {
  await getEvent(eventId);
  const participant = await withEmailConflict(() =>
    insertParticipant({
      eventId,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: emptyToNull(input.phone) ?? null,
      organization: emptyToNull(input.organization) ?? null,
      jobTitle: emptyToNull(input.jobTitle) ?? null,
    }),
  );
  return toParticipantDto(participant);
}

export async function updateParticipant(
  id: string,
  input: UpdateParticipantInput,
): Promise<ParticipantDto> {
  const participant = await withEmailConflict(() =>
    updateParticipantById(id, {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: emptyToNull(input.phone),
      organization: emptyToNull(input.organization),
      jobTitle: emptyToNull(input.jobTitle),
    }),
  );
  if (!participant) throw new NotFoundError(NOT_FOUND_MESSAGE);
  return toParticipantDto(participant);
}

/** Supprime le participant ; la base supprime ses scans en cascade. */
export async function deleteParticipant(id: string): Promise<void> {
  const deleted = await deleteParticipantById(id);
  if (!deleted) throw new NotFoundError(NOT_FOUND_MESSAGE);
}
