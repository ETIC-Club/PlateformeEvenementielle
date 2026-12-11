import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/state-views";

// TODO(events): implémenter — page « Événements » (admin) : liste paginée, création, modification, suppression avec confirmation ; chaque ligne mène à /events/[id].
export function EventsView() {
  return (
    <>
      <PageHeader title="Événements" />
      <EmptyState title="Page à implémenter" />
    </>
  );
}
