// Accès base de données de la feature "users" (Drizzle).
// Seul fichier autorisé à importer `@/db/client`. Pas de règle métier ici : uniquement des requêtes.
import { and, asc, eq, ilike, or, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { accounts, sessions, users, type NewUser } from "@/db/schema";
import type { ListUsersQuery } from "@/features/users/schemas";
import { toLimitOffset } from "@/lib/pagination";

/** Fournisseur Better Auth des comptes identifiant / mot de passe. */
const CREDENTIAL_PROVIDER = "credential";

/** Code PostgreSQL d'une violation de contrainte unique. */
const UNIQUE_VIOLATION = "23505";

/** `true` si l'erreur (éventuellement enveloppée par Drizzle dans `cause`) est une violation d'unicité. */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if ((current as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
    current = current.cause;
  }
  return false;
}

/** Échappe `%`, `_` et `\` pour qu'ils soient cherchés tels quels dans un ILIKE. */
function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

/** Page de comptes (recherche sur nom et identifiant, filtre sur le rôle, tri par nom) et le total. */
export async function findUsers(query: ListUsersQuery) {
  const conditions: SQL[] = [];
  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.username, pattern))!);
  }
  if (query.role) conditions.push(eq(users.role, query.role));
  const where = and(...conditions);
  const { limit, offset } = toLimitOffset(query);

  const [items, total] = await Promise.all([
    db
      .select()
      .from(users)
      .where(where)
      // `id` en second critère : ordre stable entre les pages quand deux noms sont égaux.
      .orderBy(asc(users.name), asc(users.id))
      .limit(limit)
      .offset(offset),
    db.$count(users, where),
  ]);

  return { items, total };
}

export async function findUserById(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user;
}

/**
 * Crée le compte (`users`) et son mot de passe (`accounts`, fournisseur "credential") dans une transaction.
 * Lève une violation d'unicité (voir `isUniqueViolation`) si l'identifiant ou l'email existe déjà.
 */
export async function insertUserWithPassword(values: NewUser, passwordHash: string) {
  return db.transaction(async (tx) => {
    const [user] = await tx.insert(users).values(values).returning();
    await tx.insert(accounts).values({
      userId: user!.id,
      accountId: user!.id,
      providerId: CREDENTIAL_PROVIDER,
      password: passwordHash,
    });
    return user!;
  });
}

/**
 * Modifie le compte et, si `passwordHash` est fourni, remplace son mot de passe et ferme ses sessions
 * (reconnexion obligatoire). Renvoie le compte, ou `undefined` s'il n'existe pas.
 */
export async function updateUserById(
  id: string,
  values: Pick<Partial<NewUser>, "name" | "role">,
  passwordHash?: string,
) {
  return db.transaction(async (tx) => {
    const hasUserChanges = values.name !== undefined || values.role !== undefined;
    const [user] = hasUserChanges
      ? await tx.update(users).set(values).where(eq(users.id, id)).returning()
      : await tx.select().from(users).where(eq(users.id, id)).limit(1);
    if (!user || passwordHash === undefined) return user;

    await tx
      .update(accounts)
      .set({ password: passwordHash })
      .where(and(eq(accounts.userId, id), eq(accounts.providerId, CREDENTIAL_PROVIDER)));
    await tx.delete(sessions).where(eq(sessions.userId, id));
    return user;
  });
}

/** Renvoie `true` si une ligne a été supprimée (sessions et comptes en cascade, scans conservés). */
export async function deleteUserById(id: string) {
  const deleted = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  return deleted.length > 0;
}
