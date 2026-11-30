import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams } from "@/lib/api/parse";
import { noContent, ok } from "@/lib/api/response";
import { participantIdParamsSchema, updateParticipantSchema } from "@/features/participants/schemas";
import { editParticipant, removeParticipant, requireParticipant } from "@/features/participants/service";

type Params = { id: string };

export const GET = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id } = parseParams(params, participantIdParamsSchema);
  return ok(await requireParticipant(id));
});

export const PATCH = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id } = parseParams(params, participantIdParamsSchema);
  const input = await parseBody(request, updateParticipantSchema);
  return ok(await editParticipant(id, input));
});

export const DELETE = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id } = parseParams(params, participantIdParamsSchema);
  await removeParticipant(id);
  return noContent();
});
