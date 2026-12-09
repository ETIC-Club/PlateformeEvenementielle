import { defineRoute } from "@/lib/api/define-route";
import { parseFormFile, parseParams } from "@/lib/api/parse";
import { noContent, ok } from "@/lib/api/response";
import { badgeBackgroundFileSchema } from "@/features/badges/schemas";
import { clearBadgeBackground, setBadgeBackground } from "@/features/badges/service";
import { eventIdParamsSchema } from "@/features/events/schemas";

type Params = { id: string }; // id de l'ÉVÉNEMENT

/**
 * Envoie (ou remplace) l'image de fond des badges, champ multipart `file` (PNG / JPEG, 5 Mo max).
 * Rôles : admin. Erreurs : 400, 404.
 */
export const PUT = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const file = await parseFormFile(request, "file", badgeBackgroundFileSchema);
  return ok(await setBadgeBackground(eventId, file));
});

/** Retire le fond personnalisé (retour au badge par défaut). Rôles : admin. Erreurs : 404. */
export const DELETE = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  await clearBadgeBackground(eventId);
  return noContent();
});
