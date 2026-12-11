"use client";

// Onglet « Scanner » : la caméra et le résultat du dernier badge, grand et coloré.
// Le texte lu dans le QR (le token) n'est jamais affiché.
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2Icon,
  Loader2Icon,
  TriangleAlertIcon,
  WifiOffIcon,
  XCircleIcon,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { formatScanTime } from "@/features/scan/components/format-scan-time";
import { QrScanner } from "@/features/scan/components/qr-scanner";
import type { ScanResultDto } from "@/features/scan/schemas";
import type { ScanSessionDto } from "@/features/scan-sessions/schemas";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const INVALID_REASONS: Record<Extract<ScanResultDto, { status: "invalid" }>["reason"], string> = {
  unknown_token: "QR code inconnu",
  wrong_event: "QR d'un autre événement",
  session_closed: "Session fermée",
};

type ScanState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "done"; id: number; result: ScanResultDto }
  | { kind: "failed"; id: number; message: string };

export function ScannerPanel({ session }: { session: ScanSessionDto }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<ScanState>({ kind: "idle" });
  const latest = useRef(0);

  async function handleScan(token: string) {
    const id = ++latest.current;
    // L'ancien résultat disparaît tout de suite : il ne doit pas valider le badge suivant.
    setState({ kind: "checking" });
    try {
      const result = await api.post<ScanResultDto>(`/api/scan-sessions/${session.id}/scans`, {
        token,
      });
      if (result.status === "valid") {
        // Compteurs, historique et présences à jour.
        void queryClient.invalidateQueries({ queryKey: ["events", session.eventId, "sessions"] });
        void queryClient.invalidateQueries({ queryKey: ["scan-sessions", session.id] });
      }
      if (id !== latest.current) return; // un badge plus récent est en cours
      setState({ kind: "done", id, result });
      navigator.vibrate?.(result.status === "valid" ? 100 : [100, 100, 100]);
    } catch (error) {
      if (id !== latest.current) return;
      const message = error instanceof ApiError ? error.message : "Une erreur est survenue.";
      setState({ kind: "failed", id, message });
      navigator.vibrate?.([100, 100, 100]);
    }
  }

  return (
    <div className="space-y-3">
      {!session.isActive && (
        <p role="alert" className="rounded-lg bg-red-100 p-3 text-center font-medium text-red-900">
          Session fermée : les scans sont refusés.
        </p>
      )}
      {/* Taille limitée par la hauteur d'écran : le résultat reste visible sous la caméra. */}
      <div className="mx-auto w-full max-w-[min(18rem,36svh)]">
        <QrScanner onScan={handleScan} />
      </div>
      <div aria-live="assertive" aria-atomic="true">
        <ScanFeedback state={state} />
      </div>
    </div>
  );
}

function ScanFeedback({ state }: { state: ScanState }) {
  if (state.kind === "idle" || state.kind === "checking") {
    return (
      <p className="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border border-dashed p-8 text-center text-base">
        {state.kind === "idle" ? (
          "Présentez un badge devant la caméra."
        ) : (
          <>
            <Loader2Icon aria-hidden className="size-5 animate-spin" />
            Vérification…
          </>
        )}
      </p>
    );
  }

  // `key` : l'animation rejoue à chaque badge, même si le message est identique.
  if (state.kind === "failed") {
    return (
      <Verdict
        key={state.id}
        tone="bg-neutral-800 text-white"
        icon={<WifiOffIcon aria-hidden />}
        title="Scan non vérifié"
      >
        <p>{state.message}</p>
        <p>Retirez le badge 3 secondes, puis représentez-le.</p>
      </Verdict>
    );
  }

  const { result } = state;
  if (result.status === "invalid") {
    return (
      <Verdict
        key={state.id}
        tone="bg-red-700 text-white"
        icon={<XCircleIcon aria-hidden />}
        title={INVALID_REASONS[result.reason]}
      >
        <p>Accès refusé</p>
      </Verdict>
    );
  }

  const { participant, scan } = result;
  const name = `${participant.firstName} ${participant.lastName}`;
  if (result.status === "already_scanned") {
    return (
      <Verdict
        key={state.id}
        tone="bg-amber-400 text-amber-950"
        icon={<TriangleAlertIcon aria-hidden />}
        title="Déjà scanné"
      >
        <p className="text-xl font-semibold">{name}</p>
        <p>
          Premier passage : {formatScanTime(scan.scannedAt)}
          {scan.scannedBy && ` par ${scan.scannedBy.name}`}
        </p>
      </Verdict>
    );
  }
  return (
    <Verdict
      key={state.id}
      tone="bg-green-700 text-white"
      icon={<CheckCircle2Icon aria-hidden />}
      title="Accès autorisé"
    >
      <p className="text-xl font-semibold">{name}</p>
      {participant.organization && <p>{participant.organization}</p>}
    </Verdict>
  );
}

function Verdict({
  tone,
  icon,
  title,
  children,
}: {
  tone: string;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "animate-in fade-in zoom-in-95 flex flex-col items-center gap-1 rounded-xl p-4 text-center text-base break-words duration-200 [&>svg]:size-10",
        tone,
      )}
    >
      {icon}
      <p className="text-2xl font-bold">{title}</p>
      {children}
    </div>
  );
}
