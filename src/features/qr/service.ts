// Logique métier de la feature "qr" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import QRCode from "qrcode";

import type { QrOptions } from "@/features/qr/schemas";

/** Options de rendu d'un QR code (`download` ne concerne que la réponse HTTP). */
export type QrRenderOptions = Omit<QrOptions, "download">;

/** Image d'un QR code, prête à être envoyée (par exemple avec `fileResponse`). */
export type QrImage = {
  body: Uint8Array<ArrayBuffer> | string;
  contentType: "image/png" | "image/svg+xml";
  extension: QrOptions["format"];
};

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
