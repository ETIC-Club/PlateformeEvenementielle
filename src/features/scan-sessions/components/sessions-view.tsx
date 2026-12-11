import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/state-views";

// TODO(scan-sessions): implémenter — onglet « Sessions de scan » de l'événement (admin) : liste avec avancement
// (scannés / inscrits), création, renommage, ouverture / fermeture (isActive), suppression, et un bouton
// « Scanner » par session qui mène à /scan/[sessionId].
export function SessionsView({ eventId }: { eventId: string }) {
  void eventId;
  return (
    <>
      <PageHeader title="Sessions de scan" />
      <EmptyState title="Page à implémenter" />
    </>
  );
}
