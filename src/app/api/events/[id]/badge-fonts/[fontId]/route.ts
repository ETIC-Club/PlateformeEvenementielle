import { getBadgeFontFile } from "@/features/badges/fonts";
import { eventIdParamsSchema } from "@/features/events/schemas";
import { defineRoute } from "@/lib/api/define-route";
import { parseParams } from "@/lib/api/parse";
import { idSchema } from "@/lib/schemas";

type Params = { id: string; fontId: string };
const paramsSchema = eventIdParamsSchema.extend({ fontId: idSchema });

export const GET = defineRoute<Params>(["admin"], async ({ params }) => {
  const { id, fontId } = parseParams(params, paramsSchema);
  const font = await getBadgeFontFile(id, fontId);
  return new Response(new Uint8Array(font.data), {
    headers: {
      "Content-Type": "font/ttf",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
