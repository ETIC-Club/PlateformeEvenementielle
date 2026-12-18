"use client";

// Import Excel / CSV en trois temps : modèle, aperçu (`dryRun`, rien n'est enregistré), import.
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircleIcon, CircleCheckIcon, DownloadIcon, UploadIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IMPORT_COLUMNS, type ImportReportDto } from "@/features/import-export/schemas";
import { api, ApiError } from "@/lib/api-client";

export function ImportDialog({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <UploadIcon aria-hidden />
        Importer
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importer depuis Excel ou CSV</DialogTitle>
          <DialogDescription>
            Fichier .xlsx ou .csv de 2 000 lignes au maximum. Un aperçu s&apos;affiche avant
            l&apos;enregistrement.
          </DialogDescription>
        </DialogHeader>
        {/* Remonté à chaque ouverture : on repart de zéro. */}
        <ImportSteps eventId={eventId} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** « s » au pluriel. */
const s = (count: number) => (count > 1 ? "s" : "");

function ImportSteps({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReportDto | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  async function send(selected: File, dryRun: boolean) {
    setPending(true);
    setError(null);
    const formData = new FormData();
    formData.set("file", selected);
    try {
      const result = await api.upload<ImportReportDto>(
        `/api/events/${eventId}/participants/import`,
        formData,
        { params: { dryRun } },
      );
      setReport(result);
      if (!dryRun) {
        toast.success(
          `${result.validRows} participant${s(result.validRows)} importé${s(result.validRows)}`,
        );
        await queryClient.invalidateQueries({ queryKey: ["events"] });
      }
    } catch (caught) {
      setReport(null);
      setError(caught);
    } finally {
      setPending(false);
    }
  }

  if (!report) {
    return (
      <div className="space-y-4">
        <a
          href={`/api/events/${eventId}/participants/import/template`}
          className={buttonVariants({ variant: "outline" })}
        >
          <DownloadIcon aria-hidden />
          Télécharger le modèle
        </a>
        <div className="space-y-2">
          <Label htmlFor="import-file">Votre fichier rempli (.xlsx ou .csv)</Label>
          <Input
            id="import-file"
            type="file"
            accept=".xlsx,.csv"
            disabled={pending}
            onChange={(e) => {
              const selected = e.target.files?.[0];
              e.target.value = ""; // pour pouvoir choisir à nouveau le même fichier
              if (!selected) return;
              setFile(selected);
              void send(selected, true);
            }}
          />
        </div>
        {pending && <p role="status">Analyse du fichier…</p>}
        {error !== null && <ImportError error={error} />}
      </div>
    );
  }

  const imported = !report.dryRun;
  const rowsInError = new Set(report.errors.map((issue) => issue.row)).size;
  return (
    <div className="space-y-4">
      {imported ? (
        <Alert>
          <CircleCheckIcon />
          <AlertTitle>
            {report.validRows} participant{s(report.validRows)} importé{s(report.validRows)}
          </AlertTitle>
        </Alert>
      ) : (
        <p>
          <span className="font-medium">{file?.name}</span> : {report.totalRows} ligne
          {s(report.totalRows)} lue{s(report.totalRows)}, <b>{report.validRows} à importer</b>,{" "}
          {report.duplicates.length} doublon{s(report.duplicates.length)}, {rowsInError} en erreur.
        </p>
      )}

      <IssueList
        title="Doublons (non importés)"
        issues={report.duplicates.map((duplicate) => ({
          row: duplicate.row,
          text: `${duplicate.email} : ${
            duplicate.reason === "in_file" ? "déjà dans le fichier" : "déjà inscrit"
          }`,
        }))}
      />
      <IssueList
        title="Erreurs (lignes non importées)"
        issues={report.errors.map((issue) => ({
          row: issue.row,
          text: `${IMPORT_COLUMNS.find((c) => c.key === issue.field)?.header ?? "Ligne"} : ${issue.message}`,
        }))}
      />
      {error !== null && <ImportError error={error} />}

      <div className="flex flex-wrap justify-end gap-2">
        {imported ? (
          <Button type="button" onClick={onClose}>
            Terminer
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setReport(null)}
            >
              Changer de fichier
            </Button>
            <Button
              type="button"
              disabled={pending || report.validRows === 0 || !file}
              onClick={() => file && void send(file, false)}
            >
              {pending
                ? "Import en cours…"
                : `Importer ${report.validRows} participant${s(report.validRows)}`}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function ImportError({ error }: { error: unknown }) {
  const apiError = error instanceof ApiError ? error : null;
  const missing = (apiError?.details as { missingHeaders?: string[] } | undefined)?.missingHeaders;
  return (
    <Alert variant="destructive">
      <AlertCircleIcon />
      <AlertTitle>
        {apiError?.fieldErrors.file?.[0] ?? apiError?.message ?? "Une erreur est survenue."}
      </AlertTitle>
      {missing && (
        <AlertDescription>
          Colonnes manquantes dans la première ligne : {missing.join(", ")}.
        </AlertDescription>
      )}
    </Alert>
  );
}

const MAX_ISSUES_SHOWN = 50;

function IssueList({ title, issues }: { title: string; issues: { row: number; text: string }[] }) {
  if (issues.length === 0) return null;
  return (
    <section className="space-y-1">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="max-h-40 divide-y overflow-y-auto rounded-md border text-sm">
        {issues.slice(0, MAX_ISSUES_SHOWN).map((issue, index) => (
          <li key={index} className="px-3 py-1.5 break-words">
            <span className="text-muted-foreground">Ligne {issue.row} — </span>
            {issue.text}
          </li>
        ))}
        {issues.length > MAX_ISSUES_SHOWN && (
          <li className="text-muted-foreground px-3 py-1.5">
            … et {issues.length - MAX_ISSUES_SHOWN} de plus
          </li>
        )}
      </ul>
    </section>
  );
}
