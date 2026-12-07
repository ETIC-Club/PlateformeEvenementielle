import { QrScannerDemo } from "@/features/scan/components/qr-scanner-demo";

// TODO(scan): implémenter — écran /scan/[sessionId] avec trois onglets : « Scanner » (caméra, résultat vert /
// orange / rouge), « Historique » et « Scannés / non scannés » (rafraîchis par polling).
// En attendant F5, cet écran affiche le prototype de lecture caméra (T6) : réutiliser `QrScanner`
// (qr-scanner.tsx) et supprimer `QrScannerDemo`.
export function ScanSessionView({ sessionId }: { sessionId: string }) {
  void sessionId;
  return <QrScannerDemo />;
}
