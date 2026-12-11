import { formatDateTime } from "@/lib/format";

/** « 14:32 » pour aujourd'hui, date et heure sinon (événement sur plusieurs jours). */
export function formatScanTime(iso: string) {
  const date = new Date(iso);
  if (date.toDateString() !== new Date().toDateString()) return formatDateTime(iso);
  return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}
