"use client";

import {
  Scanner,
  type IDetectedBarcode,
  type IScannerError,
  type ScannerErrorKind,
} from "@yudiel/react-qr-scanner";
import { useRef, useState } from "react";

/**
 * Lecteur de QR code par la caméra (tâche T6), réutilisé par l'écran de scan (F5).
 *
 * - Caméra arrière par défaut sur téléphone ; ne lit que les QR codes.
 * - La caméra exige une origine sécurisée : HTTPS en production, `localhost` en développement
 *   (sur téléphone : tunnel HTTPS, voir le README).
 * - Décodage : la bibliothèque télécharge à la première utilisation un module WebAssembly
 *   (~1 Mo) depuis le CDN jsDelivr. Sans accès à ce CDN, la lecture échoue (message d'erreur).
 */

type QrScannerProps = {
  /** Texte lu dans le QR code (pour nous : le `qrToken` du participant). */
  onScan: (text: string) => void;
  /** `true` : caméra figée, plus aucune lecture (ex. pendant l'affichage d'un résultat). */
  paused?: boolean;
  /**
   * Le MÊME QR n'est signalé à nouveau qu'après être resté hors de la caméra pendant ce délai (ms).
   * Un badge tenu devant la caméra n'est donc lu qu'une fois, mais on peut rescanner volontairement
   * la même personne en le retirant puis en le représentant. Défaut : 3 s.
   */
  repeatDelayMs?: number;
};

const ERROR_MESSAGES: Partial<Record<ScannerErrorKind, string>> = {
  "permission-denied":
    "L'accès à la caméra a été refusé. Autorisez la caméra pour ce site dans les réglages du navigateur, puis réessayez.",
  "no-camera": "Aucune caméra n'a été trouvée sur cet appareil.",
  "in-use":
    "La caméra est déjà utilisée par une autre application ou un autre onglet. Fermez-la, puis réessayez.",
  overconstrained: "La caméra demandée n'est pas disponible sur cet appareil.",
  "insecure-context":
    "La caméra ne fonctionne que sur une adresse sécurisée (https://…, ou localhost en développement).",
  unsupported:
    "Ce navigateur ne permet pas d'utiliser la caméra. Essayez une version récente de Chrome, Safari ou Firefox.",
};
const DEFAULT_ERROR_MESSAGE =
  "Impossible de démarrer la lecture. Vérifiez la connexion et la caméra, puis réessayez.";

export function QrScanner({ onScan, paused = false, repeatDelayMs = 3000 }: QrScannerProps) {
  const [error, setError] = useState<IScannerError | null>(null);
  /** Change à chaque « Réessayer » pour remonter un lecteur neuf. */
  const [attempt, setAttempt] = useState(0);
  /** Dernier QR vu et quand il a été vu pour la dernière fois (mis à jour à chaque détection). */
  const lastSeen = useRef<{ text: string; at: number } | null>(null);

  function handleScan(codes: IDetectedBarcode[]) {
    const text = codes[0]?.rawValue.trim();
    if (!text) return;
    const now = Date.now();
    const previous = lastSeen.current;
    lastSeen.current = { text, at: now };
    if (previous && previous.text === text && now - previous.at < repeatDelayMs) return;
    onScan(text);
  }

  if (error) {
    return (
      <div
        role="alert"
        className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 text-red-900"
      >
        <p>{ERROR_MESSAGES[error.kind] ?? DEFAULT_ERROR_MESSAGE}</p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setAttempt((value) => value + 1);
          }}
          className="rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white"
        >
          Réessayer
        </button>
      </div>
    );
  }

  return (
    <Scanner
      key={attempt}
      onScan={handleScan}
      onError={setError}
      formats={["qr_code"]}
      constraints={{ facingMode: "environment" }}
      paused={paused}
      // Sans `allowMultiple`, la bibliothèque ne relit jamais le dernier QR (impossible de rescanner
      // la même personne) : on reçoit toutes les détections et on filtre avec `repeatDelayMs`.
      allowMultiple
      scanDelay={250}
      sound={false}
      components={{ finder: true, torch: true }}
      classNames={{ container: "overflow-hidden rounded-lg bg-black" }}
    />
  );
}
