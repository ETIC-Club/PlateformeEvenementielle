import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams } from "@/lib/api/parse";
import { fileResponse } from "@/lib/api/response";
import { generateBadgesBodySchema } from "@/features/badges/schemas";
import { generateEventBadges } from "@/features/badges/service";
import { eventIdParamsSchema } from "@/features/events/schemas";

/**
 * Génère UN PDF contenant les badges (une page par participant). Corps : `{ participantIds? }`
 * (tous les participants si omis, 500 max par appel). Rôles : admin. Erreurs : 400, 404.
 */
export const POST = defineRoute<{ id: string }>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const input = await parseBody(request, generateBadgesBodySchema);
  const { body, filename } = await generateEventBadges(eventId, input);
  return fileResponse(body, { contentType: "application/pdf", filename });
});
