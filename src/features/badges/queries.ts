// Accès base de données de la feature "badges" (Drizzle).
// Seul fichier autorisé à importer `@/db/client`. Pas de règle métier ici : uniquement des requêtes.
import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { events } from "@/db/schema";

/** Réglages des badges d'un événement, ou `undefined` s'il n'existe pas. */
export async function findEventBadgeSettings(eventId: string) {
  const [event] = await db
    .select({
      id: events.id,
      name: events.name,
      badgeBackgroundUrl: events.badgeBackgroundUrl,
      badgeLayout: events.badgeLayout,
    })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  return event;
}

/** Renvoie `true` si l'événement existe (et a été modifié). `null` = mise en page par défaut. */
export async function updateEventBadgeLayout(eventId: string, layout: unknown) {
  const updated = await db
    .update(events)
    .set({ badgeLayout: layout })
    .where(eq(events.id, eventId))
    .returning({ id: events.id });
  return updated.length > 0;
}

/** Renvoie `true` si l'événement existe (et a été modifié). `null` = pas de fond. */
export async function updateEventBadgeBackground(eventId: string, url: string | null) {
  const updated = await db
    .update(events)
    .set({ badgeBackgroundUrl: url })
    .where(eq(events.id, eventId))
    .returning({ id: events.id });
  return updated.length > 0;
}
