import { defineRoute } from "@/lib/api/define-route";
import { parseParams, parseQuery } from "@/lib/api/parse";
import { paginated } from "@/lib/api/response";
import { listSessionParticipantsQuerySchema } from "@/features/scan/schemas";
import { listSessionParticipants } from "@/features/scan/service";
import { scanSessionIdParamsSchema } from "@/features/scan-sessions/schemas";

/**
 * Participants de l'événement de la session, avec leur état dans CETTE session.
 * `?status=scanned | not_scanned | all`. Rôles : admin, agent. Erreurs : 404.
 */
export const GET = defineRoute<{ id: string }>(["admin", "agent"], async ({ request, params }) => {
  const { id } = parseParams(params, scanSessionIdParamsSchema);
  const query = parseQuery(request, listSessionParticipantsQuerySchema);
  const { items, meta } = await listSessionParticipants(id, query);
  return paginated(items, meta);
});
