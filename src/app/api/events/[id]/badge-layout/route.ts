import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams } from "@/lib/api/parse";
import { noContent, ok } from "@/lib/api/response";
import { badgeLayoutSchema } from "@/features/badges/schemas";
import { getBadgeLayout, resetBadgeLayout, saveBadgeLayout } from "@/features/badges/service";
import { eventIdParamsSchema } from "@/features/events/schemas";

type Params = { id: string }; // id de l'ÉVÉNEMENT

/**
 * Mise en page des badges de l'événement : celle enregistrée, sinon `DEFAULT_BADGE_LAYOUT`
 * (`isDefault: true`). Rôles : admin. Erreurs : 404.
 */
export const GET = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  return ok(await getBadgeLayout(eventId));
});

/** Enregistre la mise en page (objet complet). Rôles : admin. Erreurs : 400, 404. */
export const PUT = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const layout = await parseBody(request, badgeLayoutSchema);
  return ok(await saveBadgeLayout(eventId, layout));
});

/** Revient à la mise en page par défaut. Rôles : admin. Erreurs : 404. */
export const DELETE = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  await resetBadgeLayout(eventId);
  return noContent();
});
