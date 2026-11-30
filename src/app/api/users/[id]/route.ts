import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams } from "@/lib/api/parse";
import { noContent, ok } from "@/lib/api/response";
import { updateUserSchema, userIdParamsSchema } from "@/features/users/schemas";
import { deleteUser, getUser, updateUser } from "@/features/users/service";

type Params = { id: string };

/** Détail d'un compte. Rôles : admin. Erreurs : 404. */
export const GET = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id } = parseParams(params, userIdParamsSchema);
  return ok(await getUser(id));
});

/** Modifie nom, rôle ou mot de passe d'un compte. Rôles : admin. Erreurs : 400, 404, 409 (retirer son propre rôle admin). */
export const PATCH = defineRoute<Params>(["admin"], async ({ request, params, user }) => {
  const { id } = parseParams(params, userIdParamsSchema);
  const input = await parseBody(request, updateUserSchema);
  return ok(await updateUser(id, input, user.id));
});

/** Supprime un compte (ses scans passés sont conservés). Rôles : admin. Erreurs : 404, 409 (supprimer son propre compte). */
export const DELETE = defineRoute<Params>(["admin"], async ({ params, user }) => {
  const { id } = parseParams(params, userIdParamsSchema);
  await deleteUser(id, user.id);
  return noContent();
});
