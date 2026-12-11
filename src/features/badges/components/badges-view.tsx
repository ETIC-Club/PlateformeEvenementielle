"use client";

// Onglet « QR & badges » de l'événement : impression (tous ou un par un) et design du badge.
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BackgroundCard } from "@/features/badges/components/background-card";
import { LayoutEditor } from "@/features/badges/components/layout-editor";
import { PrintPanel } from "@/features/badges/components/print-panel";

export function BadgesView({ eventId }: { eventId: string }) {
  return (
    <Tabs defaultValue="print">
      <TabsList className="mb-4 w-full sm:w-fit">
        <TabsTrigger value="print">Imprimer</TabsTrigger>
        <TabsTrigger value="design">Design du badge</TabsTrigger>
      </TabsList>
      <TabsContent value="print">
        <PrintPanel eventId={eventId} />
      </TabsContent>
      {/* Gardé monté : des réglages non enregistrés ne sont pas perdus en changeant d'onglet. */}
      <TabsContent value="design" keepMounted className="space-y-4">
        <BackgroundCard eventId={eventId} />
        <LayoutEditor eventId={eventId} />
      </TabsContent>
    </Tabs>
  );
}
