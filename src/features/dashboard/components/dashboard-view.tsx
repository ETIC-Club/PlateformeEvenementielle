import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/state-views";

// TODO(dashboard): implémenter — Page dashboard (statistiques, polling).
export function DashboardView() {
  return (
    <>
      <PageHeader title="Tableau de bord" />
      <EmptyState title="Page à implémenter" />
    </>
  );
}
