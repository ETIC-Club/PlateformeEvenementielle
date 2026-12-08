import { participantIdParamsSchema } from "@/features/participants/schemas";
import { qrOptionsQuerySchema } from "@/features/qr/schemas";
import { getParticipantQr } from "@/features/qr/service";
import { defineRoute } from "@/lib/api/define-route";
import { parseParams, parseQuery } from "@/lib/api/parse";
import { fileResponse } from "@/lib/api/response";

/**
 * Image du QR code d'un participant (PNG ou SVG), personnalisable par la query string
 * (size, color, background, margin, format). `?download=true` force le téléchargement.
 * Rôles : admin. Erreurs : 400, 404.
 */
export const GET = defineRoute<{ id: string }>(["admin"], async ({ request, params }) => {
  const { id } = parseParams(params, participantIdParamsSchema);
  const { download, ...options } = parseQuery(request, qrOptionsQuerySchema);

  const qr = await getParticipantQr(id, options);
  return fileResponse(qr.body, {
    contentType: qr.contentType,
    filename: qr.filename,
    inline: !download,
  });
});
