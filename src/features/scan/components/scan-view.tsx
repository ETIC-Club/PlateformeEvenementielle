import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/state-views";

// TODO(scan): implémenter — page /scan (admin et agent) : choisir l'événement (le plus proche en premier) puis
// une session ACTIVE (carte « Entrée principale 12/20 ») qui mène à /scan/[sessionId]. Parcours rapide, pensé mobile.
export function ScanView() {
  return (
    <>
      <PageHeader title="Scan" />
      <EmptyState title="Page à implémenter" />
    </>
  );
}
