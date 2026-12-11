import { EmptyState } from "@/components/common/state-views";

// TODO(participants): implémenter — onglet « Participants » de l'événement : tableau, recherche, filtres, formulaire, UI d'import Excel (aperçu puis rapport) et bouton d'export.
export function ParticipantsView({ eventId }: { eventId: string }) {
  void eventId;
  return <EmptyState title="Participants : page à implémenter" />;
}
