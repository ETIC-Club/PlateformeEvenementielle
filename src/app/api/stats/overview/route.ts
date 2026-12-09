import { defineRoute } from "@/lib/api/define-route";
import { ok } from "@/lib/api/response";
import { getOverviewStats } from "@/features/dashboard/service";

/** Vue d'ensemble : totaux et taux de présence par événement. Rôles : admin. */
export const GET = defineRoute(["admin"], async () => {
  return ok(await getOverviewStats());
});
