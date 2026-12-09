import { defineRoute } from "@/lib/api/define-route";
import { parseParams } from "@/lib/api/parse";
import { ok } from "@/lib/api/response";
import { getEventStats } from "@/features/dashboard/service";
import { eventIdParamsSchema } from "@/features/events/schemas";

/** Statistiques d'un événement : inscrits, scannés, taux, détail par session. Rôles : admin. Erreurs : 404. */
export const GET = defineRoute<{ id: string }>(["admin"], async ({ params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  return ok(await getEventStats(eventId));
});
