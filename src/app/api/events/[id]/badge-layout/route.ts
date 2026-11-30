import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams } from "@/lib/api/parse";
import { noContent, ok } from "@/lib/api/response";
import { mockNotFoundIf } from "@/lib/mock";
import {
  DEFAULT_BADGE_LAYOUT,
  badgeLayoutSchema,
  type BadgeLayoutDto,
} from "@/features/badges/schemas";
import { eventIdParamsSchema } from "@/features/events/schemas";

type Params = { id: string }; // id de l'ÉVÉNEMENT

/**
 * Mise en page des badges de l'événement : celle enregistrée, sinon `DEFAULT_BADGE_LAYOUT`
 * (`isDefault: true`). Rôles : admin. Erreurs : 404.
 */
export const GET = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);

  // TODO(badges): implémenter — lire events.badgeLayout (NULL ou invalide → mise en page par défaut)
  mockNotFoundIf(eventId, "Événement introuvable");
  return ok<BadgeLayoutDto>({ layout: DEFAULT_BADGE_LAYOUT, isDefault: true });
});

/** Enregistre la mise en page (objet complet). Rôles : admin. Erreurs : 400, 404. */
export const PUT = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const layout = await parseBody(request, badgeLayoutSchema);

  // TODO(badges): implémenter — enregistrer `layout` dans events.badgeLayout
  mockNotFoundIf(eventId, "Événement introuvable");
  return ok<BadgeLayoutDto>({ layout, isDefault: false });
});

/** Revient à la mise en page par défaut. Rôles : admin. Erreurs : 404. */
export const DELETE = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);

  // TODO(badges): implémenter — remettre events.badgeLayout à NULL
  mockNotFoundIf(eventId, "Événement introuvable");
  return noContent();
});
