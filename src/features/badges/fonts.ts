import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";

import {
  findBadgeFontFiles,
  findEventBadgeSettings,
  insertBadgeFont,
  listEventBadgeFonts,
} from "@/features/badges/queries";
import { BADGE_TEXT_FIELDS, type BadgeLayout } from "@/features/badges/schemas";
import { NotFoundError, ValidationError } from "@/lib/errors";

export function embedBadgeFont(pdf: PDFDocument, data: Uint8Array) {
  pdf.registerFontkit(fontkit);
  return pdf.embedFont(data, { subset: true });
}

export function selectedBadgeFontIds(layout: BadgeLayout) {
  return [...new Set(BADGE_TEXT_FIELDS.flatMap((key) => layout[key].fontId ?? []))];
}

export async function getBadgeFonts(eventId: string) {
  if (!(await findEventBadgeSettings(eventId))) throw new NotFoundError("Événement introuvable");
  return listEventBadgeFonts(eventId);
}

export async function getBadgeFontFile(eventId: string, fontId: string) {
  const [font] = await findBadgeFontFiles(eventId, [fontId]);
  if (!font) throw new NotFoundError("Police introuvable");
  return font;
}

function isStaticTrueType(data: Buffer) {
  if (data.length < 12 || data.readUInt32BE(0) !== 0x00010000) return false;

  const tables = data.readUInt16BE(4);
  if (12 + tables * 16 > data.length) return false;
  for (let index = 0; index < tables; index++) {
    const entry = 12 + index * 16;
    const tag = data.toString("ascii", entry, entry + 4);
    const offset = data.readUInt32BE(entry + 8);
    const length = data.readUInt32BE(entry + 12);
    if (tag === "fvar" || offset + length > data.length) return false;
  }
  return true;
}

export async function addBadgeFont(eventId: string, file: File) {
  if (!(await findEventBadgeSettings(eventId))) throw new NotFoundError("Événement introuvable");
  const data = Buffer.from(await file.arrayBuffer());
  const invalidFile = () =>
    new ValidationError("Police invalide", {
      formErrors: [],
      fieldErrors: { file: ["Choisissez une police statique TTF valide"] },
    });
  if (!isStaticTrueType(data)) throw invalidFile();

  try {
    const pdf = await PDFDocument.create();
    const font = await embedBadgeFont(pdf, data);
    const [firstCharacter] = font.getCharacterSet();
    if (firstCharacter === undefined) throw invalidFile();
    const sample = String.fromCodePoint(firstCharacter);
    font.widthOfTextAtSize(sample, 12);
    pdf.addPage().drawText(sample, { font });
    await pdf.save();
  } catch {
    throw invalidFile();
  }

  const name = file.name.slice(0, -4).trim().slice(0, 120) || "Police personnalisée";
  return insertBadgeFont({ eventId, name, data });
}
