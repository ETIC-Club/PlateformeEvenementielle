import { NextResponse } from "next/server";

import { eventIdParamsSchema } from "@/features/events/schemas";
import { qrOptionsQuerySchema } from "@/features/qr/schemas";
import { streamEventQrZip } from "@/features/qr/service";
import { defineRoute } from "@/lib/api/define-route";
import { parseParams, parseQuery } from "@/lib/api/parse";

/**
 * Téléchargement en masse : archive ZIP des QR codes de tous les participants de l'événement
 * (un fichier `<nom>-<prénom>.<format>` par participant), mêmes options que le QR unitaire.
 * Rôles : admin. Erreurs : 400, 404.
 */
export const GET = defineRoute<{ id: string }>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const options = parseQuery(request, qrOptionsQuerySchema);

  const { stream, filename } = await streamEventQrZip(eventId, options);
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
});
