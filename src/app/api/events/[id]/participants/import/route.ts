import { defineRoute } from "@/lib/api/define-route";
import { parseFormFile, parseParams, parseQuery } from "@/lib/api/parse";
import { ok } from "@/lib/api/response";
import { fileSchema } from "@/lib/schemas";
import { eventIdParamsSchema } from "@/features/events/schemas";
import { importParticipants } from "@/features/import-export/service";
import {
  IMPORT_MAX_BYTES,
  IMPORT_MIME_TYPES,
  importQuerySchema,
} from "@/features/import-export/schemas";

type Params = { id: string }; // id de l'ÉVÉNEMENT

/**
 * Import Excel ou CSV (.xlsx / .csv, champ multipart `file`). Importe les lignes valides et renvoie un rapport.
 * `?dryRun=true` : analyse seulement, n'enregistre rien. Rôles : admin. Erreurs : 400, 404.
 * Les lignes en doublon ou en erreur NE font PAS échouer la requête : elles sont dans le rapport.
 */
export const POST = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const { dryRun } = parseQuery(request, importQuerySchema);
  const file = await parseFormFile(
    request,
    "file",
    fileSchema({ maxBytes: IMPORT_MAX_BYTES, mimeTypes: IMPORT_MIME_TYPES }),
  );

  return ok(await importParticipants(eventId, file, dryRun));
});
