import { defineRoute } from "@/lib/api/define-route";
import { parseParams, parseQuery } from "@/lib/api/parse";
import { fileResponse } from "@/lib/api/response";
import { badgeDownloadQuerySchema } from "@/features/badges/schemas";
import { generateParticipantBadge } from "@/features/badges/service";
import { participantIdParamsSchema } from "@/features/participants/schemas";

/** Badge PDF d'un participant (aperçu ou `?download=true`). Rôles : admin. Erreurs : 404. */
export const GET = defineRoute<{ id: string }>(["admin"], async ({ request, params }) => {
  const { id } = parseParams(params, participantIdParamsSchema);
  const { download } = parseQuery(request, badgeDownloadQuerySchema);
  const { body, filename } = await generateParticipantBadge(id);
  return fileResponse(body, { contentType: "application/pdf", filename, inline: !download });
});
