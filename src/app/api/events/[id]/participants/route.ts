import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams, parseQuery } from "@/lib/api/parse";
import { created, paginated } from "@/lib/api/response";
import { eventIdParamsSchema } from "@/features/events/schemas";
import { addParticipant, listParticipants } from "@/features/participants/service";
import { createParticipantSchema, listParticipantsQuerySchema } from "@/features/participants/schemas";

type Params = { id: string };

export const GET = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id } = parseParams(params, eventIdParamsSchema);
  const query = parseQuery(request, listParticipantsQuerySchema);
  const { rows, meta } = await listParticipants(id, query);
  return paginated(rows, meta);
});

export const POST = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id } = parseParams(params, eventIdParamsSchema);
  const input = await parseBody(request, createParticipantSchema);
  return created(await addParticipant(id, input));
});
