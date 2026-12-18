// Logique métier de la feature "import-export" : orchestre les queries, applique les règles,
// lance des AppError. Aucun import de `next/*` : doit rester testable seul.
import ExcelJS from "exceljs";

import { getEvent } from "@/features/events/service";
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_ROWS,
  type ExportQuery,
  type ImportReportDto,
} from "@/features/import-export/schemas";
import {
  findRegisteredEmailsByEventId,
  insertImportedParticipant,
} from "@/features/import-export/queries";
import { createParticipantSchema } from "@/features/participants/schemas";
import { listAllParticipantsOfEvent } from "@/features/participants/service";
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

const CSV_IMPORT_SEPARATORS = [";", ",", "\t"] as const;

/** Décode un CSV : UTF-8 (avec ou sans BOM), sinon Windows-1252 (« CSV » enregistré par Excel en français). */
function decodeCsv(buffer: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

/**
 * Lit un CSV (RFC 4180 : guillemets, `""`, retours à la ligne dans une cellule). Le séparateur
 * (`;`, `,` ou tabulation) est deviné sur la ligne d'en-têtes. Toutes les valeurs restent du texte.
 */
function parseCsv(text: string): string[][] {
  const headerLine = text.split(/\r?\n/, 1)[0] ?? "";
  const separator = CSV_IMPORT_SEPARATORS.reduce((best, candidate) =>
    headerLine.split(candidate).length > headerLine.split(best).length ? candidate : best,
  );

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (inQuotes) {
      if (char !== '"') {
        cell += char;
      } else if (text.charAt(index + 1) === '"') {
        cell += '"';
        index += 1;
      } else {
        inQuotes = false;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === separator) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text.charAt(index + 1) === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Charge la première feuille d'un .xlsx, ou un .csv dans une feuille en mémoire. */
async function readImportWorksheet(file: File): Promise<ExcelJS.Worksheet> {
  const fileName = file.name.toLowerCase();
  const workbook = new ExcelJS.Workbook();

  if (fileName.endsWith(".csv")) {
    const worksheet = workbook.addWorksheet("Participants");
    // Cellules en texte brut : pas de conversion qui effacerait le 0 du début des téléphones.
    for (const values of parseCsv(decodeCsv(await file.arrayBuffer()))) worksheet.addRow(values);
    return worksheet;
  }

  if (!fileName.endsWith(".xlsx")) {
    throw new ValidationError("Le fichier doit être au format .xlsx ou .csv");
  }
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new ValidationError("Le fichier Excel est invalide");
  }
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new ValidationError("Le fichier Excel ne contient aucune feuille");
  return worksheet;
}

/** Analyse un fichier Excel ou CSV, puis importe ses lignes valides sauf en mode aperçu. */
export async function importParticipants(
  eventId: string,
  file: File,
  dryRun: boolean,
): Promise<ImportReportDto> {
  const worksheet = await readImportWorksheet(file);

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

const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const CSV_SEPARATOR = ";";
const CSV_FORMULA_START = /^[=+\-@\t\r]/;
const CSV_PHONE_LIKE = /^[+-]?[\d\s().-]+$/;

/**
 * Prépare une valeur pour le CSV : neutralise les formules (Excel exécute `=…`, `@…`, etc.) sauf
 * pour les numéros comme `+213 555…`, puis met entre guillemets si besoin (RFC 4180).
 */
function toCsvCell(value: string | null) {
  let text = value ?? "";
  if (CSV_FORMULA_START.test(text) && !CSV_PHONE_LIKE.test(text)) text = `'${text}`;
  if (/[";\r\n]/.test(text)) text = `"${text.replaceAll('"', '""')}"`;
  return text;
}

export type ExportFile = {
  body: Uint8Array<ArrayBuffer> | string;
  contentType: string;
  filename: string;
};

/**
 * Exporte tous les participants de l'événement avec les colonnes de l'import : CSV (UTF-8 avec
 * BOM, séparateur `;`, lisible par Excel en français) ou Excel. `NotFoundError` si l'événement
 * n'existe pas.
 */
export async function exportParticipants(
  eventId: string,
  format: ExportQuery["format"],
): Promise<ExportFile> {
  const participants = await listAllParticipantsOfEvent(eventId);

  if (format === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Participants");
    worksheet.columns = IMPORT_COLUMNS.map(({ key, header }) => ({ key, header, width: 24 }));
    worksheet.getRow(1).font = { bold: true };
    worksheet.getColumn("phone").numFmt = "@";
    for (const participant of participants) {
      worksheet.addRow(
        Object.fromEntries(IMPORT_COLUMNS.map(({ key }) => [key, participant[key] ?? ""])),
      );
    }
    const buffer = await workbook.xlsx.writeBuffer();
    return {
      body: new Uint8Array(buffer),
      contentType: XLSX_CONTENT_TYPE,
      filename: "participants.xlsx",
    };
  }

  const lines = [
    IMPORT_COLUMNS.map(({ header }) => toCsvCell(header)).join(CSV_SEPARATOR),
    ...participants.map((participant) =>
      IMPORT_COLUMNS.map(({ key }) => toCsvCell(participant[key])).join(CSV_SEPARATOR),
    ),
  ];
  return {
    body: `﻿${lines.join("\r\n")}\r\n`,
    contentType: "text/csv; charset=utf-8",
    filename: "participants.csv",
  };
}
