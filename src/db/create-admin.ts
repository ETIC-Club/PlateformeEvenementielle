import { config } from "dotenv";

/**
 * Crée un compte administrateur SANS toucher aux autres données (utilisable en production,
 * contrairement au seed). Sert à créer le premier admin ; les autres comptes (agents…) se créent
 * ensuite depuis la page « Comptes » de l'application.
 *
 *   DATABASE_URL="<url>" ADMIN_PASSWORD="<mot de passe>" pnpm exec tsx src/db/create-admin.ts <identifiant> ["Nom affiché"]
 *
 * Sans DATABASE_URL dans l'environnement, la base de `.env.local` est utilisée.
 */
config({ path: ".env.local" });
config();

async function main() {
  const [username, name = "Administrateur"] = process.argv.slice(2);
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) {
    throw new Error(
      'Usage : ADMIN_PASSWORD="<mot de passe>" pnpm exec tsx src/db/create-admin.ts <identifiant> ["Nom affiché"]',
    );
  }

  // Imports dynamiques : `env` doit être validé APRÈS le chargement des fichiers .env.
  const { createUserSchema } = await import("../features/users/schemas");
  const { createUser } = await import("../features/users/service");

  const parsed = createUserSchema.safeParse({ username, name, password, role: "admin" });
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join(".")} : ${issue.message}`,
    );
    throw new Error(`Données invalides :\n${problems.join("\n")}`);
  }

  const host = new URL(process.env.DATABASE_URL ?? "").host;
  const user = await createUser(parsed.data);
  console.log(`Compte admin « ${user.username} » créé sur ${host}.`);
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
