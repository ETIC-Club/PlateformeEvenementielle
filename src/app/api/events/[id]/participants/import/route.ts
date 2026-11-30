import ExcelJS from "exceljs";

import { defineRoute } from "@/lib/api/define-route";
import { parseFormFile, parseParams, parseQuery } from "@/lib/api/parse";
import { ok } from "@/lib/api/response";
import { ValidationError } from "@/lib/errors";
import { fileSchema } from "@/lib/schemas";
import { eventIdParamsSchema } from "@/features/events/schemas";
import { createParticipantSchema } from "@/features/participants/schemas";
import { importParticipants } from "@/features/participants/service";
import { IMPORT_COLUMNS, IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, IMPORT_MIME_TYPES, importQuerySchema } from "@/features/import-export/schemas";

type Params = { id: string };

const normalizeHeader = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

export const POST = defineRoute<Params>(["admin"], async ({ request, params }) => {
  const { id: eventId } = parseParams(params, eventIdParamsSchema);
  const { dryRun } = parseQuery(request, importQuerySchema);
  const file = await parseFormFile(request, "file", fileSchema({ maxBytes: IMPORT_MAX_BYTES, mimeTypes: IMPORT_MIME_TYPES }));
  const workbook = new ExcelJS.Workbook();
  try {
    const buffer = Buffer.from(await file.arrayBuffer()) as unknown as Parameters<typeof workbook.xlsx.load>[0];
    await workbook.xlsx.load(buffer);
  } catch {
    throw new ValidationError("Le fichier Excel est invalide ou endommagé");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 1) throw new ValidationError("Le fichier Excel ne contient aucune feuille ou en-tête");
  const headers = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, column) => headers.set(normalizeHeader(cell.text), column));
  const columns = IMPORT_COLUMNS.map(({ key, header }) => ({ key, column: headers.get(normalizeHeader(header)) }));
  const missing = columns.filter(({ column }) => column === undefined);
  if (missing.length) throw new ValidationError(`Colonnes manquantes : ${missing.map(({ key }) => key).join(", ")}`);

  const valid: Array<{ row: number; data: import("@/features/participants/schemas").CreateParticipantInput }> = [];
  const errors: Array<{ row: number; field: "firstName" | "lastName" | "email" | "phone" | "organization" | "jobTitle" | null; message: string }> = [];
  let totalRows = 0;
  for (let index = 2; index <= sheet.rowCount; index++) {
    const row = sheet.getRow(index);
    const raw = Object.fromEntries(columns.map(({ key, column }) => [key, column === undefined ? "" : row.getCell(column).text.trim()]));
    if (Object.values(raw).every((value) => !value)) continue;
    totalRows++;
    if (totalRows > IMPORT_MAX_ROWS) throw new ValidationError(`Le fichier dépasse la limite de ${IMPORT_MAX_ROWS} lignes`);
    const parsed = createParticipantSchema.safeParse(raw);
    if (parsed.success) valid.push({ row: index, data: parsed.data });
    else {
      for (const issue of parsed.error.issues) {
        const field = typeof issue.path[0] === "string" && IMPORT_COLUMNS.some((column) => column.key === issue.path[0]) ? issue.path[0] as typeof IMPORT_COLUMNS[number]["key"] : null;
        errors.push({ row: index, field, message: issue.message });
      }
    }
  }
  return ok(await importParticipants(eventId, valid, errors, totalRows, dryRun));
});
