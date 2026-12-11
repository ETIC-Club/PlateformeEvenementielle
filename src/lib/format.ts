// Formats d'affichage communs, en français (heure locale du navigateur).
const dateTime = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
const percent = new Intl.NumberFormat("fr-FR", { style: "percent" });

/** ex. « 18 déc. 2026, 09:00 » */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

/** `rate` entre 0 et 1, ex. 0.6 → « 60 % » */
export const formatPercent = (rate: number) => percent.format(rate);
