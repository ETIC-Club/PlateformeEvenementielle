/** Code PostgreSQL d'une violation de contrainte unique. */
const UNIQUE_VIOLATION = "23505";

/**
 * `true` si l'erreur (éventuellement enveloppée par Drizzle dans `cause`) est une violation d'unicité.
 * À utiliser dans un service pour convertir un doublon en `ConflictError` (409).
 */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if ((current as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
    current = current.cause;
  }
  return false;
}
