"use client";

import {
  Scanner,
  type IDetectedBarcode,
  type IScannerError,
  type ScannerErrorKind,
} from "@yudiel/react-qr-scanner";
import { useEffect, useRef, useState } from "react";

/**
 * Lecteur de QR code par la caméra (tâche T6), réutilisé par l'écran de scan (F5).
 *
 * - Caméra arrière, objectif principal (×1) sur téléphone ; ne lit que les QR codes.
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

const ANY_BACK_CAMERA: MediaTrackConstraints = { facingMode: "environment" };
/** Noms des caméras arrière : iOS (« Back Camera », « Caméra arrière »), Android (« facing back »). */
const BACK_CAMERA = /back|rear|environment|arri[eè]re/i;
/** Objectifs à éviter : ultra grand-angle (×0,5), téléobjectif, macro, et caméras virtuelles iOS
 *  « Dual / Triple » qui démarrent sur l'ultra grand-angle. */
const SECONDARY_LENS = /ultra|grand angle|wide angle|tele|t[ée]l[ée]objectif|macro|depth|dual|double|triple/i;

/**
 * Identifiant de l'objectif principal (×1) parmi les caméras arrière, ou `undefined` (ordinateur,
 * noms illisibles…). Avec seulement `facingMode: "environment"`, beaucoup de téléphones ouvrent
 * l'ultra grand-angle : image trop large, QR minuscule. Les noms des caméras ne sont lisibles
 * qu'après autorisation : on ouvre la caméra une fois (demande d'accès), puis on la referme.
 * Sur Android (« camera2 0, facing back », « camera2 2, facing back »…), le plus petit numéro est
 * l'objectif principal.
 */
async function findMainBackCamera(): Promise<string | undefined> {
  if (!navigator.mediaDevices?.getUserMedia) return undefined;
  try {
    const probe = await navigator.mediaDevices.getUserMedia({ video: ANY_BACK_CAMERA });
    probe.getTracks().forEach((track) => track.stop());
    const lensNumber = (label: string) => Number(/\d+/.exec(label)?.[0] ?? Infinity);
    const candidates = (await navigator.mediaDevices.enumerateDevices())
      .filter(
        (device) =>
          device.kind === "videoinput" &&
          BACK_CAMERA.test(device.label) &&
          !SECONDARY_LENS.test(device.label),
      )
      .sort((a, b) => lensNumber(a.label) - lensNumber(b.label));
    return candidates[0]?.deviceId || undefined;
  } catch {
    // Le lecteur refera la demande et affichera le message d'erreur adapté.
    return undefined;
  }
}

export function QrScanner({ onScan, paused = false, repeatDelayMs = 3000 }: QrScannerProps) {
  /** Caméra à ouvrir ; `null` tant que l'objectif principal n'est pas choisi. */
  const [camera, setCamera] = useState<MediaTrackConstraints | null>(null);
  const [error, setError] = useState<IScannerError | null>(null);
  /** Change à chaque « Réessayer » pour remonter un lecteur neuf. */
  const [attempt, setAttempt] = useState(0);
  /** Dernier QR vu et quand il a été vu pour la dernière fois (mis à jour à chaque détection). */
  const lastSeen = useRef<{ text: string; at: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void findMainBackCamera().then((deviceId) => {
      // `ideal` et non `exact` : si cette caméra refuse, le navigateur en prend une autre.
      if (!cancelled) setCamera(deviceId ? { deviceId: { ideal: deviceId } } : ANY_BACK_CAMERA);
    });
    return () => {
      cancelled = true;
    };
  }, []);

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

  if (!camera) {
    return (
      <div role="status" className="grid aspect-square place-items-center rounded-lg bg-black">
        <p className="text-sm text-white/80">Ouverture de la caméra…</p>
      </div>
    );
  }

  return (
    <Scanner
      key={attempt}
      onScan={handleScan}
      onError={setError}
      formats={["qr_code"]}
      constraints={camera}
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
