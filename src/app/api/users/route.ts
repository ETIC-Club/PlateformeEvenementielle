import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseQuery } from "@/lib/api/parse";
import { created, paginated } from "@/lib/api/response";
import { createUserSchema, listUsersQuerySchema } from "@/features/users/schemas";
import { createUser, listUsers } from "@/features/users/service";

/** Liste paginée des comptes (filtres `q`, `role`). Rôles : admin. */
export const GET = defineRoute(["admin"], async ({ request }) => {
  const query = parseQuery(request, listUsersQuerySchema);
  const { items, meta } = await listUsers(query);
  return paginated(items, meta);
});

/** Crée un compte (admin ou agent). Rôles : admin. Erreurs : 400, 409 (identifiant ou email déjà pris). */
export const POST = defineRoute(["admin"], async ({ request }) => {
  const input = await parseBody(request, createUserSchema);
  return created(await createUser(input));
});
