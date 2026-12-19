import { z } from "zod";

import { fileSchema, hexColorSchema, idSchema } from "@/lib/schemas";

// ---- Format du badge -----------------------------------------------------

const MM_TO_PT = 72 / 25.4;
const BADGE_WIDTH_MM = 105;
export const BADGE_BACKGROUND_SIZE = { width: 1080, height: 1350 } as const;
const BADGE_ASPECT_RATIO = BADGE_BACKGROUND_SIZE.width / BADGE_BACKGROUND_SIZE.height;
const BADGE_HEIGHT_MM = BADGE_WIDTH_MM / BADGE_ASPECT_RATIO;

/**
 * Le badge reproduit le format 4:5 de la maquette Figma sur une page PDF de 105 × 131,25 mm.
 */
export const BADGE_PAGE = {
  widthMm: BADGE_WIDTH_MM,
  heightMm: BADGE_HEIGHT_MM,
  widthPt: BADGE_WIDTH_MM * MM_TO_PT,
  heightPt: BADGE_HEIGHT_MM * MM_TO_PT,
} as const;

/**
 * PDF en lot : planches A4 portrait de 2 × 2 badges de 100 × 125 mm, bord à bord.
 * Imprimer à 100 % pour conserver ces dimensions et les marges de découpe.
 */
export const BADGE_SHEET = {
  columns: 2,
  rows: 2,
  widthPt: 210 * MM_TO_PT,
  heightPt: 297 * MM_TO_PT,
  marginPt: 5 * MM_TO_PT,
} as const;

// ---- Fond de badge -------------------------------------------------------

export const BADGE_BACKGROUND_MAX_BYTES = 5 * 1024 * 1024; // 5 Mo
/** PNG et JPEG seulement : les bibliothèques PDF courantes n'acceptent pas le WebP. */
export const BADGE_BACKGROUND_MIME_TYPES = ["image/png", "image/jpeg"] as const;

/** Champ multipart `file` de `PUT /api/events/:id/badge-background`. */
export const badgeBackgroundFileSchema = fileSchema({
  maxBytes: BADGE_BACKGROUND_MAX_BYTES,
  mimeTypes: BADGE_BACKGROUND_MIME_TYPES,
});

export const badgeBackgroundSchema = z.object({
  badgeBackgroundUrl: z.url(),
});
export type BadgeBackgroundDto = z.infer<typeof badgeBackgroundSchema>;

// ---- Polices personnalisées ----------------------------------------------

export const badgeFontFileSchema = z
  .file()
  .min(12, "Le fichier de police est vide ou incomplet")
  .max(2 * 1024 * 1024, "La police ne doit pas dépasser 2 Mo")
  .refine((file) => /\.ttf$/i.test(file.name), "Choisissez une police TTF");

export type BadgeFontDto = { id: string; name: string };

export const BADGE_TEXT_FIELDS = ["name", "organization", "jobTitle"] as const;

// ---- Mise en page --------------------------------------------------------
//
// Toutes les positions sont en POURCENTAGE de la page (0 = bord gauche / haut, 100 = bord
// droit / bas) : la même mise en page sert à l'aperçu HTML (quelle que soit sa taille) et au PDF.
//   - Aperçu : `left: x%`, `top: y%`, `width: width%` ;
//     police en px = fontSize × largeurAperçuPx / BADGE_PAGE.widthPt.
//   - PDF : x en pt = x / 100 × BADGE_PAGE.widthPt (idem pour y avec heightPt ; l'origine des
//     bibliothèques PDF est souvent en BAS à gauche : penser à inverser y).

const percentSchema = z.number().min(0).max(100);

/**
 * Zone de texte sur une seule ligne : coin haut-gauche (`x`, `y`) et largeur (`width`) en %.
 * Si le texte est trop long pour sa zone, le PDF réduit la police (jusqu'à 6 pt) pour qu'il tienne.
 */
const badgeTextSchema = z
  .object({
    visible: z.boolean(),
    x: percentSchema,
    y: percentSchema,
    width: z.number().min(5).max(100),
    /** Taille de police en points (pt), comme dans un traitement de texte. */
    fontSize: z.number().min(6).max(72),
    color: hexColorSchema,
    align: z.enum(["left", "center", "right"]),
    bold: z.boolean(),
    fontId: idSchema.nullable().default(null),
  })
  .refine((text) => text.x + text.width <= 100, {
    message: "La zone de texte dépasse le bord droit du badge",
    path: ["width"],
  });

/** Le QR est carré et toujours affiché : `size` = côté, en % de la LARGEUR de la page. */
const badgeQrSchema = z
  .object({
    x: percentSchema,
    y: percentSchema,
    /** 20 % minimum (≈ 2 cm) pour rester lisible par la caméra. */
    size: z.number().min(20, "Le QR doit faire au moins 20 % de la largeur du badge").max(100),
  })
  .refine((qr) => qr.x + qr.size <= 100, {
    message: "Le QR dépasse le bord droit du badge",
    path: ["size"],
  });

const badgeLayoutFields = z.object({
  qr: badgeQrSchema,
  name: badgeTextSchema,
  organization: badgeTextSchema,
  jobTitle: badgeTextSchema,
});

const maxQrTop = (size: number) => 100 - size * BADGE_ASPECT_RATIO;

/**
 * Mise en page des badges d'un événement : où placer le QR, le nom (prénom + nom),
 * l'organisation et le poste (`jobTitle`). Corps de `PUT /api/events/:id/badge-layout`
 * (objet complet, pas de modification partielle).
 */
export const badgeLayoutSchema = badgeLayoutFields.refine(({ qr }) => qr.y <= maxQrTop(qr.size), {
  message: "Le QR dépasse le bas du badge",
  path: ["qr", "size"],
});
export type BadgeLayout = z.infer<typeof badgeLayoutSchema>;

/** Les mises en page A6 enregistrées peuvent avoir un QR plus proche du bas. */
export const storedBadgeLayoutSchema = badgeLayoutFields
  .refine(({ qr }) => qr.y + (qr.size * 105) / 148 <= 100)
  .transform((layout) => ({
    ...layout,
    qr: { ...layout.qr, y: Math.min(layout.qr.y, maxQrTop(layout.qr.size)) },
  }));

/** Mise en page utilisée tant que l'événement n'en a pas enregistré (`events.badge_layout` NULL). */
export const DEFAULT_BADGE_LAYOUT: BadgeLayout = {
  qr: { x: 30, y: 64, size: 40 },
  name: {
    visible: true,
    x: 5,
    y: 40,
    width: 90,
    fontSize: 20,
    color: "000000",
    align: "center",
    bold: true,
    fontId: null,
  },
  organization: {
    visible: true,
    x: 5,
    y: 50,
    width: 90,
    fontSize: 12,
    color: "333333",
    align: "center",
    bold: false,
    fontId: null,
  },
  jobTitle: {
    visible: true,
    x: 5,
    y: 56,
    width: 90,
    fontSize: 11,
    color: "333333",
    align: "center",
    bold: false,
    fontId: null,
  },
};

/** Réponse de `GET` / `PUT /api/events/:id/badge-layout`. */
export const badgeLayoutResponseSchema = z.object({
  layout: badgeLayoutSchema,
  /** `true` si l'événement n'a pas de mise en page enregistrée (`layout` = `DEFAULT_BADGE_LAYOUT`). */
  isDefault: z.boolean(),
});
export type BadgeLayoutDto = z.infer<typeof badgeLayoutResponseSchema>;

// ---- Génération PDF ------------------------------------------------------

export const BADGES_BATCH_MAX = 500;

/** Corps de `POST /api/events/:id/badges`. Sans `participantIds` : tous les participants. */
export const generateBadgesBodySchema = z.object({
  participantIds: z.array(idSchema).min(1).max(BADGES_BATCH_MAX).optional(),
});
export type GenerateBadgesInput = z.infer<typeof generateBadgesBodySchema>;

/** `?download=true` → téléchargement plutôt qu'affichage dans le navigateur. */
export const badgeDownloadQuerySchema = z.object({
  download: z.stringbool().default(false),
});
