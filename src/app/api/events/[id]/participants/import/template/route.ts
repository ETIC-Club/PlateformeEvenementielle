import { defineRoute } from "@/lib/api/define-route";
import { parseParams } from "@/lib/api/parse";
import { fileResponse } from "@/lib/api/response";
import { eventIdParamsSchema } from "@/features/events/schemas";
import { generateImportTemplate } from "@/features/import-export/service";

/** Télécharge le modèle Excel vide (en-têtes IMPORT_COLUMNS). Rôles : admin. */
export const GET = defineRoute<{ id: string }>(["admin"], async ({ params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);

  const template = await generateImportTemplate(eventId);
  return fileResponse(template, {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename: "modele-import-participants.xlsx",
  });
});
