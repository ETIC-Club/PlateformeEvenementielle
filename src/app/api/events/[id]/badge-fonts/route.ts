import { addBadgeFont, getBadgeFonts } from "@/features/badges/fonts";
import { badgeFontFileSchema } from "@/features/badges/schemas";
import { eventIdParamsSchema } from "@/features/events/schemas";
import { defineRoute } from "@/lib/api/define-route";
import { parseFormFile, parseParams } from "@/lib/api/parse";
import { created, ok } from "@/lib/api/response";

type Params = { id: string };

export const GET = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id } = parseParams(params, eventIdParamsSchema);
  return ok(await getBadgeFonts(id));
});

export const POST = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id } = parseParams(params, eventIdParamsSchema);
  const file = await parseFormFile(request, "file", badgeFontFileSchema);
  return created(await addBadgeFont(id, file));
});
