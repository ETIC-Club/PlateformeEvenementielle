import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams } from "@/lib/api/parse";
import { noContent, ok } from "@/lib/api/response";
import {
  participantIdParamsSchema,
  updateParticipantSchema,
} from "@/features/participants/schemas";
import {
  deleteParticipant,
  getParticipantById,
  updateParticipant,
} from "@/features/participants/service";

type Params = { id: string };

/** Détail d'un participant. Rôles : admin. Erreurs : 404. */
export const GET = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id } = parseParams(params, participantIdParamsSchema);
  return ok(await getParticipantById(id));
});

/** Modifie un participant (champs partiels). Rôles : admin. Erreurs : 400, 404, 409 (email déjà pris). */
export const PATCH = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id } = parseParams(params, participantIdParamsSchema);
  const input = await parseBody(request, updateParticipantSchema);
  return ok(await updateParticipant(id, input));
});

/** Supprime un participant et ses scans. Rôles : admin. Erreurs : 404. */
export const DELETE = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id } = parseParams(params, participantIdParamsSchema);
  await deleteParticipant(id);
  return noContent();
});
