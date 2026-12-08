// Logique métier de la feature "scan" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import {
  findParticipantByQrToken,
  findParticipantsOfSession,
  findScanOfParticipant,
  findScansOfSession,
  insertScanIfAbsent,
} from "@/features/scan/queries";
import type {
  ListScansQuery,
  ListSessionParticipantsQuery,
  ScanHistoryItemDto,
  ScanResultDto,
  SessionParticipantDto,
} from "@/features/scan/schemas";
import { getScanSession } from "@/features/scan-sessions/service";
import { buildMeta, type Paginated } from "@/lib/pagination";
import type { UserRef } from "@/lib/schemas";

/** Utilisateur connecté qui scanne (sous-ensemble de `SessionUser`). */
type Scanner = UserRef;

/**
 * Valide un token lu dans un QR code pour une session (diagramme de séquence de docs/DATABASE.md).
 * `NotFoundError` si la session n'existe pas ; sinon toujours un résultat :
 * `invalid` (session fermée, token inconnu, participant d'un autre événement), `valid` ou
 * `already_scanned` (avec le scan d'origine). Le doublon est détecté par la base
 * (`INSERT … ON CONFLICT DO NOTHING`) : deux scans simultanés ne donnent qu'un seul `valid`.
 */
export async function validateScan(
  sessionId: string,
  token: string,
  scanner: Scanner,
): Promise<ScanResultDto> {
  const session = await getScanSession(sessionId);
  if (!session.isActive) return { status: "invalid", reason: "session_closed" };

  const found = await findParticipantByQrToken(token);
  if (!found) return { status: "invalid", reason: "unknown_token" };
  const { eventId, ...participant } = found;
  if (eventId !== session.eventId) return { status: "invalid", reason: "wrong_event" };

  // Deux tentatives : si le scan qui a provoqué le conflit disparaît entre l'INSERT et le SELECT
  // (session ou participant supprimé entre-temps), on recommence au lieu d'échouer.
  for (let attempt = 0; attempt < 2; attempt++) {
    const inserted = await insertScanIfAbsent(session.id, participant.id, scanner.id);
    if (inserted) {
      return {
        status: "valid",
        participant,
        scan: {
          id: inserted.id,
          scannedAt: inserted.scannedAt.toISOString(),
          scannedBy: { id: scanner.id, name: scanner.name },
        },
      };
    }

    const existing = await findScanOfParticipant(session.id, participant.id);
    if (existing) {
      return {
        status: "already_scanned",
        participant,
        scan: {
          id: existing.id,
          scannedAt: existing.scannedAt.toISOString(),
          scannedBy: existing.scannedBy,
        },
      };
    }
  }
  // Le scan existant a disparu deux fois de suite : la session ou le participant a été supprimé.
  await getScanSession(sessionId);
  return { status: "invalid", reason: "unknown_token" };
}

/** Historique d'une session, du plus récent au plus ancien par défaut ; `NotFoundError` si inconnue. */
export async function listSessionScans(
  sessionId: string,
  query: ListScansQuery,
): Promise<Paginated<ScanHistoryItemDto>> {
  await getScanSession(sessionId);
  const { items, total } = await findScansOfSession(sessionId, query);
  return {
    items: items.map((item) => ({
      id: item.id,
      scannedAt: item.scannedAt.toISOString(),
      participant: item.participant,
      scannedBy: item.scannedBy,
    })),
    meta: buildMeta(query, total),
  };
}

/**
 * Participants de l'événement de la session avec leur état dans CETTE session
 * (filtre `status` = all | scanned | not_scanned) ; `NotFoundError` si la session est inconnue.
 */
export async function listSessionParticipants(
  sessionId: string,
  query: ListSessionParticipantsQuery,
): Promise<Paginated<SessionParticipantDto>> {
  const session = await getScanSession(sessionId);
  const { items, total } = await findParticipantsOfSession(session.id, session.eventId, query);
  return {
    items: items.map((item) => ({
      participant: item.participant,
      scanned: item.scanId !== null,
      scannedAt: item.scannedAt?.toISOString() ?? null,
      scannedBy: item.scannedBy,
    })),
    meta: buildMeta(query, total),
  };
}
