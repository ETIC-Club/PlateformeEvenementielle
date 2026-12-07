"use client";

import { useState } from "react";

import { QrScanner } from "@/features/scan/components/qr-scanner";

// PROTOTYPE T6 — à supprimer par F5, qui garde `QrScanner` et envoie le texte lu à
// `POST /api/scan-sessions/:id/scans`. Ici, rien n'est envoyé : on affiche seulement ce qui est lu.
// (L'écran final ne doit pas afficher le token, seulement le résultat du scan.)

type Read = { id: number; text: string; at: string };

export function QrScannerDemo() {
  const [reads, setReads] = useState<Read[]>([]);
  const [paused, setPaused] = useState(false);

  function handleScan(text: string) {
    setReads((previous) =>
      [{ id: Date.now(), text, at: new Date().toLocaleTimeString("fr-FR") }, ...previous].slice(
        0,
        5,
      ),
    );
  }

  const [last, ...older] = reads;

  return (
    <main className="mx-auto w-full max-w-md space-y-4 p-4">
      <h1 className="text-xl font-semibold">Prototype de lecture QR</h1>
      <p className="text-sm opacity-75">
        Présentez un QR code devant la caméra : le texte lu s&apos;affiche ci-dessous. Rien
        n&apos;est enregistré.
      </p>

      <QrScanner onScan={handleScan} paused={paused} />

      <button
        type="button"
        onClick={() => setPaused((value) => !value)}
        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-medium"
      >
        {paused ? "Reprendre la lecture" : "Mettre en pause"}
      </button>

      <section aria-live="polite" className="space-y-2">
        {last ? (
          <div className="rounded-lg border border-green-300 bg-green-50 p-3 text-green-950">
            <p className="text-xs text-green-800">Dernier QR lu à {last.at}</p>
            <p data-testid="last-read" className="font-mono text-sm break-all">
              {last.text}
            </p>
          </div>
        ) : (
          <p className="text-sm opacity-60">Aucun QR lu pour l&apos;instant.</p>
        )}
        {older.length > 0 && (
          <ul className="space-y-1 text-xs opacity-75">
            {older.map((read) => (
              <li key={read.id} className="font-mono break-all">
                {read.at} — {read.text}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
