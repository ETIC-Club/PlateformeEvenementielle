import { EmptyState } from "@/components/common/state-views";

// TODO(badges): implémenter — onglet « QR & badges » de l'événement : téléchargement des QR (options taille / couleurs), fond de badge, éditeur de mise en page (voir `badgeLayoutSchema`), aperçu, PDF unitaire et en lot.
export function BadgesView({ eventId }: { eventId: string }) {
  void eventId;
  return <EmptyState title="QR & badges : page à implémenter" />;
}
