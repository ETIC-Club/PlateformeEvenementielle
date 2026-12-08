import { defineRoute } from "@/lib/api/define-route";
import { parseBody, parseParams, parseQuery } from "@/lib/api/parse";
import { ok, paginated } from "@/lib/api/response";
import {
  listScansQuerySchema,
  scanRequestSchema,
  type ScanResultDto,
} from "@/features/scan/schemas";
import { listSessionScans, validateScan } from "@/features/scan/service";
import { scanSessionIdParamsSchema } from "@/features/scan-sessions/schemas";

type Params = { id: string }; // id de la SESSION de scan

/** Historique des scans de la session (récents d'abord), paginé. Rôles : admin, agent. Erreurs : 404. */
export const GET = defineRoute<Params>(["admin", "agent"], async ({ request, params }) => {
  const { id } = parseParams(params, scanSessionIdParamsSchema);
  const query = parseQuery(request, listScansQuerySchema);
  const { items, meta } = await listSessionScans(id, query);
  return paginated(items, meta);
});

/**
 * Valide un token lu dans un QR code. Renvoie TOUJOURS 200 avec `status` = "valid" | "already_scanned"
 * | "invalid" (voir ScanResultDto). Rôles : admin, agent. Erreurs : 400 (token absent), 404 (session).
 */
export const POST = defineRoute<Params>(["admin", "agent"], async ({ request, params, user }) => {
  const { id } = parseParams(params, scanSessionIdParamsSchema);
  const { token } = await parseBody(request, scanRequestSchema);
  return ok<ScanResultDto>(await validateScan(id, token, { id: user.id, name: user.name }));
});
