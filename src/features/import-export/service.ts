// Logique métier de la feature "import-export" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import ExcelJS from "exceljs";

import { getEvent } from "@/features/events/service";
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_ROWS,
  type ImportReportDto,
} from "@/features/import-export/schemas";
import {
  findRegisteredEmailsByEventId,
  insertImportedParticipant,
} from "@/features/import-export/queries";
import { createParticipantSchema } from "@/features/participants/schemas";
import { isUniqueViolation } from "@/lib/db-errors";
import { ValidationError } from "@/lib/errors";

const HEADER_NORMALIZATION = /[\u0300-\u036f]/g;

function normalizeHeader(value: string) {
  return value.trim().normalize("NFD").replace(HEADER_NORMALIZATION, "").toLowerCase();
}

function hasData(row: ExcelJS.Row) {
  for (let columnIndex = 1; columnIndex <= row.cellCount; columnIndex += 1) {
    const value = row.getCell(columnIndex).text.trim();
    if (value !== "") return true;
  }
  return false;
}

function validationField(path: PropertyKey[]): ImportReportDto["errors"][number]["field"] {
  const field = path[0];
  if (typeof field !== "string") return null;
  return IMPORT_COLUMNS.find((column) => column.key === field)?.key ?? null;
}

/** Analyse un classeur Excel, puis importe ses lignes valides sauf en mode aperçu. */
export async function importParticipants(
  eventId: string,
  file: File,
  dryRun: boolean,
): Promise<ImportReportDto> {
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    throw new ValidationError("Le fichier doit être au format .xlsx");
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new ValidationError("Le fichier Excel est invalide");
  }

  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new ValidationError("Le fichier Excel ne contient aucune feuille");

  let dataRowCount = 0;
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (hasData(row)) dataRowCount += 1;
  }
  if (dataRowCount > IMPORT_MAX_ROWS) {
    throw new ValidationError(`Le fichier dépasse la limite de ${IMPORT_MAX_ROWS} lignes`);
  }

  const headerRow = worksheet.getRow(1);
  const headerIndexes = new Map<string, number>();
  for (let columnIndex = 1; columnIndex <= headerRow.cellCount; columnIndex += 1) {
    const header = normalizeHeader(headerRow.getCell(columnIndex).text);
    const column = IMPORT_COLUMNS.find((candidate) => normalizeHeader(candidate.header) === header);
    if (column && !headerIndexes.has(column.key)) headerIndexes.set(column.key, columnIndex);
  }

  const missingHeaders = IMPORT_COLUMNS.filter(
    (column) => column.required && !headerIndexes.has(column.key),
  ).map((column) => column.header);
  if (missingHeaders.length > 0) {
    throw new ValidationError("En-têtes obligatoires manquants", { missingHeaders });
  }

  await getEvent(eventId);
  const existingParticipants = await findRegisteredEmailsByEventId(eventId);
  const registeredEmails = new Set(existingParticipants.map(({ email }) => email.toLowerCase()));
  const seenEmails = new Set<string>();
  const report: ImportReportDto = {
    dryRun,
    totalRows: 0,
    validRows: 0,
    duplicates: [],
    errors: [],
  };

  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (!hasData(row)) continue;
    report.totalRows += 1;

    const input: Record<string, string> = {};
    for (const column of IMPORT_COLUMNS) {
      const columnIndex = headerIndexes.get(column.key);
      if (columnIndex !== undefined) {
        input[column.key] = row.getCell(columnIndex).text;
      }
    }

    const parsed = createParticipantSchema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        report.errors.push({
          row: rowNumber,
          field: validationField(issue.path),
          message: issue.message,
        });
      }
      continue;
    }

    const email = parsed.data.email.toLowerCase();
    if (seenEmails.has(email)) {
      report.duplicates.push({ row: rowNumber, email, reason: "in_file" });
      continue;
    }
    seenEmails.add(email);

    if (registeredEmails.has(email)) {
      report.duplicates.push({ row: rowNumber, email, reason: "already_registered" });
      continue;
    }

    if (!dryRun) {
      try {
        await insertImportedParticipant({
          eventId,
          ...parsed.data,
          phone: parsed.data.phone || null,
          organization: parsed.data.organization || null,
          jobTitle: parsed.data.jobTitle || null,
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        report.duplicates.push({ row: rowNumber, email, reason: "already_registered" });
        continue;
      }
    }

    report.validRows += 1;
  }

  return report;
}

/** Génère le modèle vide avec les mêmes colonnes que l'import et l'export. */
export async function generateImportTemplate(eventId: string): Promise<Uint8Array<ArrayBuffer>> {
  await getEvent(eventId);

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Participants");
  worksheet.columns = IMPORT_COLUMNS.map(({ key, header }) => ({
    key,
    header,
    width: 24,
  }));
  worksheet.getRow(1).font = { bold: true };
  // Colonne au format « texte » : sinon Excel transforme 0555123456 en nombre et efface le 0 du début.
  worksheet.getColumn("phone").numFmt = "@";
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
