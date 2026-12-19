// Logique métier de la feature "badges" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import {
  PDFDocument,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

import { embedBadgeFont, selectedBadgeFontIds } from "@/features/badges/fonts";
import { detectImageKind, isReadableImage } from "@/features/badges/image";
import {
  findBadgeFontFiles,
  findEventBadgeSettings,
  listEventBadgeFonts,
  updateEventBadgeBackground,
  updateEventBadgeLayout,
} from "@/features/badges/queries";
import {
  BADGE_PAGE,
  BADGE_SHEET,
  BADGES_BATCH_MAX,
  DEFAULT_BADGE_LAYOUT,
  storedBadgeLayoutSchema,
  type BadgeBackgroundDto,
  type BadgeLayout,
  type BadgeLayoutDto,
  type GenerateBadgesInput,
} from "@/features/badges/schemas";
import { getParticipantById, listAllParticipantsOfEvent } from "@/features/participants/service";
import type { ParticipantDto } from "@/features/participants/schemas";
import { generateQr } from "@/features/qr/service";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getStorage } from "@/lib/storage";

const EVENT_NOT_FOUND_MESSAGE = "Événement introuvable";
const PARTICIPANT_NOT_FOUND_MESSAGE = "Participant introuvable";
const MIN_FONT_SIZE = 6;
/** Côté du QR en pixels : ≈ 400 px pour 4 cm (240 points par pouce), assez pour l'impression. */
const QR_RENDER_PX = 400;
const fontCharacterSets = new WeakMap<PDFFont, Set<number>>();

export type BadgePdf = {
  body: Uint8Array<ArrayBuffer>;
  filename: string;
};

type EventBadgeSettings = NonNullable<Awaited<ReturnType<typeof findEventBadgeSettings>>>;

async function getEventBadgeSettings(eventId: string): Promise<EventBadgeSettings> {
  const event = await findEventBadgeSettings(eventId);
  if (!event) throw new NotFoundError(EVENT_NOT_FOUND_MESSAGE);
  return event;
}

/** Relit `events.badge_layout` : NULL ou contenu invalide → mise en page par défaut. */
function readLayout(stored: unknown): BadgeLayoutDto {
  const parsed = stored == null ? undefined : storedBadgeLayoutSchema.safeParse(stored);
  return parsed?.success
    ? { layout: parsed.data, isDefault: false }
    : { layout: DEFAULT_BADGE_LAYOUT, isDefault: true };
}

// ---- Mise en page --------------------------------------------------------

export async function getBadgeLayout(eventId: string): Promise<BadgeLayoutDto> {
  const event = await getEventBadgeSettings(eventId);
  return readLayout(event.badgeLayout);
}

/** `layout` est déjà validé par `badgeLayoutSchema` (route). */
export async function saveBadgeLayout(
  eventId: string,
  layout: BadgeLayout,
): Promise<BadgeLayoutDto> {
  const selectedFonts = selectedBadgeFontIds(layout);
  if (selectedFonts.length) {
    const fonts = new Set((await listEventBadgeFonts(eventId)).map(({ id }) => id));
    if (selectedFonts.some((fontId) => !fonts.has(fontId))) {
      throw new ValidationError("Une police sélectionnée n'appartient pas à cet événement");
    }
  }
  const updated = await updateEventBadgeLayout(eventId, layout);
  if (!updated) throw new NotFoundError(EVENT_NOT_FOUND_MESSAGE);
  return { layout, isDefault: false };
}

export async function resetBadgeLayout(eventId: string): Promise<void> {
  const updated = await updateEventBadgeLayout(eventId, null);
  if (!updated) throw new NotFoundError(EVENT_NOT_FOUND_MESSAGE);
}

// ---- Fond ----------------------------------------------------------------

/** Supprime un fichier du stockage sans faire échouer la requête (fichier orphelin au pire). */
async function deleteStoredFileQuietly(url: string) {
  try {
    await getStorage().delete(url);
  } catch (error) {
    console.error("Suppression du fond de badge impossible", error);
  }
}

/** `file` est déjà validé (taille, type MIME) par `badgeBackgroundFileSchema` (route). */
export async function setBadgeBackground(eventId: string, file: File): Promise<BadgeBackgroundDto> {
  const event = await getEventBadgeSettings(eventId);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectImageKind(bytes);
  if (!kind || !(await isReadableImage(bytes))) {
    throw new ValidationError("Données invalides", {
      formErrors: [],
      fieldErrors: { file: ["Le fichier n'est pas une image PNG ou JPEG valide"] },
    });
  }

  const stored = await getStorage().put(
    `badges/${eventId}/background.${kind === "png" ? "png" : "jpg"}`,
    bytes,
    { contentType: `image/${kind}` },
  );
  const updated = await updateEventBadgeBackground(eventId, stored.url);
  if (!updated) {
    // Événement supprimé entre-temps : ne pas laisser le fichier orphelin.
    await deleteStoredFileQuietly(stored.url);
    throw new NotFoundError(EVENT_NOT_FOUND_MESSAGE);
  }
  if (event.badgeBackgroundUrl) await deleteStoredFileQuietly(event.badgeBackgroundUrl);
  return { badgeBackgroundUrl: stored.url };
}

export async function clearBadgeBackground(eventId: string): Promise<void> {
  const event = await getEventBadgeSettings(eventId);
  await updateEventBadgeBackground(eventId, null);
  if (event.badgeBackgroundUrl) await deleteStoredFileQuietly(event.badgeBackgroundUrl);
}

// ---- PDF -----------------------------------------------------------------

type BadgeAssets = {
  layout: BadgeLayout;
  background: PDFImage | undefined;
  regular: PDFFont;
  bold: PDFFont;
  customFonts: Map<string, PDFFont>;
};

async function loadBackground(pdf: PDFDocument, url: string | null) {
  if (!url) return undefined;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Fond de badge illisible (${response.status})`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!(await isReadableImage(bytes))) throw new Error("Fond de badge : image illisible");
  return detectImageKind(bytes) === "png" ? pdf.embedPng(bytes) : pdf.embedJpg(bytes);
}

async function createBadgeDocument(event: EventBadgeSettings) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Badges — ${event.name}`);
  const layout = readLayout(event.badgeLayout).layout;
  const fontIds = selectedBadgeFontIds(layout);
  const [background, regular, bold, fonts] = await Promise.all([
    loadBackground(pdf, event.badgeBackgroundUrl),
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
    fontIds.length ? findBadgeFontFiles(event.id, fontIds) : [],
  ]);
  const customFonts = new Map<string, PDFFont>();
  for (const font of fonts) {
    customFonts.set(font.id, await embedBadgeFont(pdf, font.data));
  }
  const assets: BadgeAssets = {
    layout,
    background,
    regular,
    bold,
    customFonts,
  };
  return { pdf, assets };
}

/**
 * Les polices standard du PDF (WinAnsi) couvrent le français mais pas tous les alphabets :
 * on retire les accents des caractères non couverts, puis on remplace le reste par « ? ».
 */
function toEncodableText(text: string, font: PDFFont): string {
  const cached = fontCharacterSets.get(font);
  const characterSet = cached ?? new Set(font.getCharacterSet());
  if (!cached) fontCharacterSets.set(font, characterSet);
  const replacement = characterSet.has(63) ? "?" : characterSet.has(32) ? " " : "";
  return Array.from(text.normalize("NFC").replace(/\s+/g, " ").trim())
    .map((char) => {
      if (characterSet.has(char.codePointAt(0)!)) return char;
      const stripped = char.normalize("NFD").replace(/[̀-ͯ]/g, "");
      return Array.from(stripped).every((c) => characterSet.has(c.codePointAt(0)!))
        ? stripped
        : replacement;
    })
    .join("");
}

/** Taille de police qui fait tenir `text` dans `maxWidth` (jusqu'à 6 pt), puis « … » si nécessaire. */
function fitText(text: string, font: PDFFont, fontSize: number, maxWidth: number) {
  let size = fontSize;
  while (size > MIN_FONT_SIZE && font.widthOfTextAtSize(text, size) > maxWidth) {
    size = Math.max(MIN_FONT_SIZE, size - 0.5);
  }
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return { text, size };

  const suffix = toEncodableText("…", font).trim();
  const characters = Array.from(text);
  while (characters.length) {
    characters.pop();
    const fitted = characters.join("").trimEnd() + suffix;
    if (font.widthOfTextAtSize(fitted, size) <= maxWidth) return { text: fitted, size };
  }
  return { text: "", size };
}

function hexToRgb(hex: string) {
  const value = Number.parseInt(hex, 16);
  return rgb(((value >> 16) & 0xff) / 255, ((value >> 8) & 0xff) / 255, (value & 0xff) / 255);
}

function drawText(
  page: PDFPage,
  rawText: string | null,
  box: BadgeLayout["name"],
  assets: BadgeAssets,
) {
  if (!box.visible || !rawText?.trim()) return;
  const customFont = box.fontId ? assets.customFonts.get(box.fontId) : undefined;
  const standardFont = box.bold ? assets.bold : assets.regular;
  const font = customFont ?? standardFont;
  const boxX = (box.x / 100) * BADGE_PAGE.widthPt;
  const boxWidth = (box.width / 100) * BADGE_PAGE.widthPt;
  const { text, size } = fitText(toEncodableText(rawText, font), font, box.fontSize, boxWidth);
  if (!text) return;

  const textWidth = font.widthOfTextAtSize(text, size);
  const offset =
    box.align === "center"
      ? (boxWidth - textWidth) / 2
      : box.align === "right"
        ? boxWidth - textWidth
        : 0;
  // L'origine du PDF est en BAS à gauche : `y` (haut de la zone) devient la ligne de base du texte.
  const top = BADGE_PAGE.heightPt - (box.y / 100) * BADGE_PAGE.heightPt;
  page.drawText(text, {
    x: boxX + offset,
    y: top - font.heightAtSize(size, { descender: false }),
    size,
    font,
    color: hexToRgb(box.color),
  });
}

async function addBadgePage(pdf: PDFDocument, assets: BadgeAssets, participant: ParticipantDto) {
  const page = pdf.addPage([BADGE_PAGE.widthPt, BADGE_PAGE.heightPt]);
  if (assets.background) {
    page.drawImage(assets.background, {
      x: 0,
      y: 0,
      width: BADGE_PAGE.widthPt,
      height: BADGE_PAGE.heightPt,
    });
  }

  const { layout } = assets;
  const qr = await generateQr(participant.qrToken, {
    format: "png",
    size: QR_RENDER_PX,
    margin: 2,
    color: "000000",
    background: "ffffff",
  });
  const qrImage = await pdf.embedPng(qr.body);
  // Compresse l'image tout de suite : sans cela pdf-lib garde les pixels de TOUS les QR en mémoire
  // jusqu'à l'enregistrement (plus de 1 Go pour 500 badges).
  await qrImage.embed();
  const qrSide = (layout.qr.size / 100) * BADGE_PAGE.widthPt;
  page.drawImage(qrImage, {
    x: (layout.qr.x / 100) * BADGE_PAGE.widthPt,
    y: BADGE_PAGE.heightPt - (layout.qr.y / 100) * BADGE_PAGE.heightPt - qrSide,
    width: qrSide,
    height: qrSide,
  });

  drawText(page, `${participant.firstName} ${participant.lastName}`, layout.name, assets);
  drawText(page, participant.organization, layout.organization, assets);
  drawText(page, participant.jobTitle, layout.jobTitle, assets);
}

/** Nom de fichier ASCII sûr pour l'en-tête `Content-Disposition`. */
function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Badge PDF d'un participant ; `NotFoundError` si le participant n'existe pas. */
export async function generateParticipantBadge(participantId: string): Promise<BadgePdf> {
  const participant = await getParticipantById(participantId);
  const event = await getEventBadgeSettings(participant.eventId);
  const { pdf, assets } = await createBadgeDocument(event);
  await addBadgePage(pdf, assets, participant);
  const slug = slugify(`${participant.lastName}-${participant.firstName}`);
  return {
    body: new Uint8Array(await pdf.save()),
    filename: `badge-${slug || participant.id}.pdf`,
  };
}

/**
 * Place les pages de `badges` sur des planches A4 de `BADGE_SHEET.columns` ×
 * `BADGE_SHEET.rows`, de gauche à droite puis de haut en bas, avec un trait gris clair de découpe.
 */
async function imposeOnSheets(badges: PDFDocument, title: string): Promise<PDFDocument> {
  await badges.flush();
  const sheets = await PDFDocument.create();
  sheets.setTitle(title);
  const embedded = await sheets.embedPdf(badges, badges.getPageIndices());

  const { columns, rows, widthPt, heightPt, marginPt } = BADGE_SHEET;
  const scale = Math.min(
    (widthPt - 2 * marginPt) / columns / BADGE_PAGE.widthPt,
    (heightPt - 2 * marginPt) / rows / BADGE_PAGE.heightPt,
  );
  const badgeWidth = BADGE_PAGE.widthPt * scale;
  const badgeHeight = BADGE_PAGE.heightPt * scale;
  // Grille centrée sur la feuille ; origine du PDF en BAS à gauche.
  const left = (widthPt - columns * badgeWidth) / 2;
  const top = (heightPt + rows * badgeHeight) / 2;
  const perSheet = columns * rows;

  for (let start = 0; start < embedded.length; start += perSheet) {
    const page = sheets.addPage([widthPt, heightPt]);
    embedded.slice(start, start + perSheet).forEach((badge, slot) => {
      const x = left + (slot % columns) * badgeWidth;
      const y = top - (Math.floor(slot / columns) + 1) * badgeHeight;
      page.drawPage(badge, { x, y, width: badgeWidth, height: badgeHeight });
      page.drawRectangle({
        x,
        y,
        width: badgeWidth,
        height: badgeHeight,
        borderColor: rgb(0.8, 0.8, 0.8),
        borderWidth: 0.5,
      });
    });
  }
  return sheets;
}

/**
 * Badges d'un événement dans un seul PDF à imprimer : planches A4 de 4 badges (`BADGE_SHEET`),
 * dans l'ordre de `participantIds`, ou tous les participants (triés par nom) si absent.
 * `NotFoundError` si l'événement ou l'un des participants (de cet événement) n'existe pas.
 */
export async function generateEventBadges(
  eventId: string,
  input: GenerateBadgesInput,
): Promise<BadgePdf> {
  const event = await getEventBadgeSettings(eventId);
  const all = await listAllParticipantsOfEvent(eventId);

  let selected = all;
  if (input.participantIds) {
    const byId = new Map(all.map((participant) => [participant.id, participant]));
    selected = [...new Set(input.participantIds)].map((id) => {
      const participant = byId.get(id);
      if (!participant) throw new NotFoundError(PARTICIPANT_NOT_FOUND_MESSAGE);
      return participant;
    });
  } else if (all.length > BADGES_BATCH_MAX) {
    throw new ValidationError(
      `Plus de ${BADGES_BATCH_MAX} participants : générez les badges par lots avec participantIds`,
    );
  }
  if (selected.length === 0) {
    throw new ValidationError("Aucun participant dans cet événement");
  }

  const { pdf, assets } = await createBadgeDocument(event);
  for (const participant of selected) {
    await addBadgePage(pdf, assets, participant);
  }
  const sheets = await imposeOnSheets(pdf, `Badges — ${event.name}`);
  return {
    body: new Uint8Array(await sheets.save()),
    filename: `badges-${slugify(event.name) || event.id}.pdf`,
  };
}
