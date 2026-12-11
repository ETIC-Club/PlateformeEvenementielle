import { EmptyState } from "@/components/common/state-views";

// TODO(scan-sessions): implémenter — onglet « Sessions de scan » de l'événement (admin) : liste avec avancement
// (scannés / inscrits), création, renommage, ouverture / fermeture (isActive), suppression, et un bouton
// « Scanner » par session qui mène à /scan/[sessionId].
export function SessionsView({ eventId }: { eventId: string }) {
  void eventId;
  return <EmptyState title="Sessions de scan : page à implémenter" />;
}
