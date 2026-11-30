// Logique métier de la feature "users" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import { hashPassword } from "better-auth/crypto";

import type { User } from "@/db/schema";
import {
  deleteUserById,
  findUserById,
  findUsers,
  insertUserWithPassword,
  updateUserById,
} from "@/features/users/queries";
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
  UserDto,
} from "@/features/users/schemas";
import { isUniqueViolation } from "@/lib/db-errors";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { buildMeta, type Paginated } from "@/lib/pagination";

const NOT_FOUND_MESSAGE = "Utilisateur introuvable";

/** Domaine des emails générés quand l'admin n'en fournit pas (Better Auth exige un email). */
const GENERATED_EMAIL_DOMAIN = "club.local";

/** Ne renvoie jamais le mot de passe : il vit dans `accounts`, pas dans `users`. */
function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function listUsers(query: ListUsersQuery): Promise<Paginated<UserDto>> {
  const { items, total } = await findUsers(query);
  return { items: items.map(toUserDto), meta: buildMeta(query, total) };
}

/** Lit un compte ; lance `NotFoundError` s'il n'existe pas. */
export async function getUser(id: string): Promise<UserDto> {
  const user = await findUserById(id);
  if (!user) throw new NotFoundError(NOT_FOUND_MESSAGE);
  return toUserDto(user);
}

/** Crée un compte ; `ConflictError` si l'identifiant ou l'email est déjà utilisé. */
export async function createUser(input: CreateUserInput): Promise<UserDto> {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await insertUserWithPassword(
      {
        name: input.name,
        username: input.username,
        displayUsername: input.username,
        email: (input.email ?? `${input.username}@${GENERATED_EMAIL_DOMAIN}`).toLowerCase(),
        // Comptes créés par un admin : pas de vérification d'email (pas d'envoi de mail).
        emailVerified: true,
        role: input.role,
      },
      passwordHash,
    );
    return toUserDto(user);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Cet identifiant ou cet email est déjà utilisé");
    }
    throw error;
  }
}

/**
 * Modifie nom, rôle ou mot de passe. Un admin ne peut pas se retirer son propre rôle admin (409).
 * Une réinitialisation de mot de passe ferme les sessions du compte.
 */
export async function updateUser(
  id: string,
  input: UpdateUserInput,
  currentUserId: string,
): Promise<UserDto> {
  if (id === currentUserId && input.role !== undefined && input.role !== "admin") {
    throw new ConflictError("Vous ne pouvez pas retirer votre propre rôle administrateur");
  }
  const passwordHash =
    input.password === undefined ? undefined : await hashPassword(input.password);
  const user = await updateUserById(id, { name: input.name, role: input.role }, passwordHash);
  if (!user) throw new NotFoundError(NOT_FOUND_MESSAGE);
  return toUserDto(user);
}

/** Supprime un compte (ses scans restent, `scannedBy` passe à `null`). On ne supprime pas son propre compte (409). */
export async function deleteUser(id: string, currentUserId: string): Promise<void> {
  if (id === currentUserId) {
    throw new ConflictError("Vous ne pouvez pas supprimer votre propre compte");
  }
  const deleted = await deleteUserById(id);
  if (!deleted) throw new NotFoundError(NOT_FOUND_MESSAGE);
}
