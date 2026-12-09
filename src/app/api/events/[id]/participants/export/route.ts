import { defineRoute } from "@/lib/api/define-route";
import { parseParams, parseQuery } from "@/lib/api/parse";
import { fileResponse } from "@/lib/api/response";
import { eventIdParamsSchema } from "@/features/events/schemas";
import { exportQuerySchema } from "@/features/import-export/schemas";
import { exportParticipants } from "@/features/import-export/service";

/** Exporte tous les participants de l'événement en CSV ou Excel. Rôles : admin. Erreurs : 404. */
export const GET = defineRoute<{ id: string }>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const { format } = parseQuery(request, exportQuerySchema);

  const { body, contentType, filename } = await exportParticipants(eventId, format);
  return fileResponse(body, { contentType, filename });
});
