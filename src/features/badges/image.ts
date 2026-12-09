// Contrôle des images de fond AVANT de les donner à pdf-lib.
import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";

export type ImageKind = "png" | "jpeg";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Côté maximal accepté pour un PNG (le format conseillé est 1240 × 1748 px). */
const PNG_MAX_SIDE_PX = 6000;
/** Nombre de valeurs par pixel selon le « color type » du PNG. */
const PNG_CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** Type réel de l'image d'après ses premiers octets (le type MIME envoyé par le client n'est pas fiable). */
export function detectImageKind(bytes: Uint8Array): ImageKind | undefined {
  if (PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  return undefined;
}

/**
 * Vrai si le PNG est complet : chaque bloc tient dans le fichier, il se termine par `IEND` et ses
 * données se décompressent. Indispensable AVANT pdf-lib, qui boucle à l'infini sur un PNG tronqué
 * (ce qui bloquerait le serveur à chaque génération de badge).
 */
function isCompletePng(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const data: Uint8Array[] = [];
  let width = 0;
  let height = 0;
  let bitsPerPixel = 0;
  let interlaced = false;

  // Un bloc = longueur (4 octets), type (4), contenu, somme de contrôle (4).
  for (let offset = PNG_SIGNATURE.length; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (offset + 12 + length > bytes.length) return false;

    if (offset === PNG_SIGNATURE.length) {
      if (type !== "IHDR" || length !== 13) return false;
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      bitsPerPixel = view.getUint8(offset + 16) * (PNG_CHANNELS[view.getUint8(offset + 17)] ?? 0);
      interlaced = view.getUint8(offset + 20) !== 0;
      if (!width || !height || !bitsPerPixel) return false;
      if (width > PNG_MAX_SIDE_PX || height > PNG_MAX_SIDE_PX) return false;
    }
    if (type === "IDAT") data.push(bytes.subarray(offset + 8, offset + 8 + length));
    if (type === "IEND") {
      const expected = height * (1 + Math.ceil((width * bitsPerPixel) / 8));
      try {
        // Borne la décompression : un petit fichier ne doit pas remplir la mémoire.
        const pixels = inflateSync(Buffer.concat(data), { maxOutputLength: expected + 8 * height });
        return interlaced || pixels.length >= expected;
      } catch {
        return false;
      }
    }
    offset += 12 + length;
  }
  return false;
}

/** Vrai si pdf-lib saura intégrer l'image : à vérifier à l'envoi ET avant chaque génération. */
export async function isReadableImage(bytes: Uint8Array): Promise<boolean> {
  const kind = detectImageKind(bytes);
  if (!kind || (kind === "png" && !isCompletePng(bytes))) return false;
  try {
    const pdf = await PDFDocument.create();
    const image = kind === "png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    await image.embed();
    return true;
  } catch {
    return false;
  }
}
