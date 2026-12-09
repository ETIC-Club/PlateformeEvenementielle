// Accès base de données de la feature "import-export" (Drizzle).
// Seul fichier autorisé à importer `@/db/client`. Pas de règle métier ici : uniquement des requêtes.
import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { participants, type NewParticipant } from "@/db/schema";

/** Emails déjà inscrits à l'événement, utilisés pour filtrer les doublons de l'import. */
export async function findRegisteredEmailsByEventId(eventId: string) {
  return db
    .select({ email: participants.email })
    .from(participants)
    .where(eq(participants.eventId, eventId));
}

/** Insère une ligne validée par le service d'import. */
export async function insertImportedParticipant(values: NewParticipant) {
  const [participant] = await db.insert(participants).values(values).returning();
  return participant!;
}
