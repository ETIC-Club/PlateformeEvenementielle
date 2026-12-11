import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/state-views";

// TODO(events): implémenter — onglet « Aperçu » de l'événement : informations, modification et statistiques
// (GET /api/events/:id/stats, rafraîchies par polling).
export function EventOverviewView({ eventId }: { eventId: string }) {
  void eventId;
  return (
    <>
      <PageHeader title="Aperçu de l'événement" />
      <EmptyState title="Page à implémenter" />
    </>
  );
}
