import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams, parseQuery } from "@/lib/api/parse";
import { created, paginated } from "@/lib/api/response";
import { eventIdParamsSchema } from "@/features/events/schemas";
import {
  createParticipantSchema,
  listParticipantsQuerySchema,
} from "@/features/participants/schemas";
import { createParticipant, listParticipants } from "@/features/participants/service";

type Params = { id: string }; // id de l'ÉVÉNEMENT

/** Participants d'un événement : recherche, filtre, tri, pagination. Rôles : admin. Erreurs : 404. */
export const GET = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const query = parseQuery(request, listParticipantsQuerySchema);
  const { items, meta } = await listParticipants(eventId, query);
  return paginated(items, meta);
});

/** Crée un participant (le `qrToken` est généré). Rôles : admin. Erreurs : 400, 404, 409 (email déjà inscrit). */
export const POST = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const input = await parseBody(request, createParticipantSchema);
  return created(await createParticipant(eventId, input));
});
