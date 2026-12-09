// Logique métier de la feature "qr" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import { strToU8, Zip, ZipPassThrough } from "fflate";
import QRCode from "qrcode";

import { getParticipantById, listAllParticipantsOfEvent } from "@/features/participants/service";
import type { QrOptions } from "@/features/qr/schemas";

/** Options de rendu d'un QR code (`download` ne concerne que la réponse HTTP). */
export type QrRenderOptions = Omit<QrOptions, "download">;

/** Image d'un QR code, prête à être envoyée (par exemple avec `fileResponse`). */
export type QrImage = {
  body: Uint8Array<ArrayBuffer> | string;
  contentType: "image/png" | "image/svg+xml";
  extension: QrOptions["format"];
};

export type ParticipantQrFile = QrImage & {
  filename: string;
};

export type EventQrZipStream = {
  stream: ReadableStream<Uint8Array<ArrayBuffer>>;
  filename: string;
};

/**
 * Nettoie un segment de nom (`nom` ou `prénom`) pour une entrée d'archive ZIP :
 * conserve les accents, retire les séparateurs de chemin et caractères interdits sous Windows/macOS/Linux.
 */
function sanitizeZipNamePart(value: string): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");
  return cleaned || "participant";
}

/**
 * Construit un nom de fichier unique `<nom>-<prénom>.<ext>` dans l'archive ZIP
 * (comparaison insensible à la casse pour éviter les collisions à l'extraction sous Windows/macOS).
 */
function buildUniqueZipEntryName(
  lastName: string,
  firstName: string,
  extension: QrOptions["format"],
  usedNames: Map<string, number>,
): string {
  const base = `${sanitizeZipNamePart(lastName)}-${sanitizeZipNamePart(firstName)}`;
  const key = base.toLowerCase();
  const count = usedNames.get(key) ?? 0;
  usedNames.set(key, count + 1);
  const suffix = count === 0 ? "" : `-${count + 1}`;
  return `${base}${suffix}.${extension}`;
}

/**
 * Nom de fichier ASCII sûr pour l'en-tête HTTP `Content-Disposition` du téléchargement unitaire.
 */
function buildAsciiQrFilename(
  lastName: string,
  firstName: string,
  participantId: string,
  extension: QrOptions["format"],
): string {
  const slug = `${lastName}-${firstName}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `qr-${slug}.${extension}` : `qr-${participantId}.${extension}`;
}

/**
 * GenereQR : image du QR code qui encode `token`.
 * Fonction pure (ni base, ni Next) : PNG binaire ou SVG texte selon `options.format`.
 */
export async function generateQr(token: string, options: QrRenderOptions): Promise<QrImage> {
  const renderOptions = {
    errorCorrectionLevel: "M",
    width: options.size,
    margin: options.margin,
    color: { dark: `#${options.color}`, light: `#${options.background}` },
  } as const;

  if (options.format === "svg") {
    const svg = await QRCode.toString(token, { ...renderOptions, type: "svg" });
    return { body: svg, contentType: "image/svg+xml", extension: "svg" };
  }

  const png = await QRCode.toBuffer(token, { ...renderOptions, type: "png" });
  // Copie dans un ArrayBuffer dédié : le Buffer de Node peut partager un pool mémoire.
  return { body: new Uint8Array(png), contentType: "image/png", extension: "png" };
}

/**
 * Lit un participant (`NotFoundError` s'il n'existe pas) et génère l'image QR de son `qrToken`.
 */
export async function getParticipantQr(
  participantId: string,
  options: QrRenderOptions,
): Promise<ParticipantQrFile> {
  const participant = await getParticipantById(participantId);
  const image = await generateQr(participant.qrToken, options);
  const filename = buildAsciiQrFilename(
    participant.lastName,
    participant.firstName,
    participant.id,
    image.extension,
  );
  return { ...image, filename };
}

/**
 * Produit en flux une archive ZIP contenant les QR codes (`<nom>-<prénom>.<format>`) de tous
 * les participants d'un événement (`NotFoundError` si l'événement n'existe pas).
 * Utilise `Zip` + `ZipPassThrough` (fflate) pour ne pas recompresser les PNG.
 */
export async function streamEventQrZip(
  eventId: string,
  options: QrRenderOptions,
): Promise<EventQrZipStream> {
  // Vérifie d'abord que l'événement existe et charge les participants avant d'ouvrir le flux HTTP.
  const participants = await listAllParticipantsOfEvent(eventId);

  let index = 0;
  let cancelled = false;
  let ended = false;
  const usedNames = new Map<string, number>();
  let zip!: Zip;

  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      zip = new Zip((err, chunk, final) => {
        if (cancelled) return;
        if (err) {
          cancelled = true;
          controller.error(err);
          return;
        }
        if (chunk.byteLength > 0) {
          controller.enqueue(new Uint8Array(chunk));
        }
        if (final) {
          controller.close();
        }
      });
    },
    async pull(controller) {
      if (cancelled) return;
      try {
        if (index < participants.length) {
          const participant = participants[index++]!;
          const entryName = buildUniqueZipEntryName(
            participant.lastName,
            participant.firstName,
            options.format,
            usedNames,
          );
          const qr = await generateQr(participant.qrToken, options);
          if (cancelled) return;

          const bytes = typeof qr.body === "string" ? strToU8(qr.body) : qr.body;
          const entry = new ZipPassThrough(entryName);
          zip.add(entry);
          entry.push(bytes, true);
        }

        if (!cancelled && !ended && index >= participants.length) {
          ended = true;
          zip.end();
        }
      } catch (error) {
        if (!cancelled) {
          cancelled = true;
          controller.error(error);
        }
      }
    },
    cancel() {
      cancelled = true;
      zip.terminate();
    },
  });

  return {
    stream,
    filename: `qr-codes-${eventId}.zip`,
  };
}
