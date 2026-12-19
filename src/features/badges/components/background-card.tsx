"use client";

// Fond du badge : envoi d'une image PNG / JPEG en pleine page ou retrait.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import { useId, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BADGE_BACKGROUND_SIZE, badgeBackgroundFileSchema } from "@/features/badges/schemas";
import type { EventDto } from "@/features/events/schemas";
import { api, ApiError } from "@/lib/api-client";

export function BackgroundCard({ eventId }: { eventId: string }) {
  const queryClient = useQueryClient();
  const inputId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Même clé que l'en-tête de l'événement : une seule requête.
  const { data: event } = useQuery({
    queryKey: ["events", eventId],
    queryFn: ({ signal }) => api.get<EventDto>(`/api/events/${eventId}`, undefined, signal),
  });
  const url = `/api/events/${eventId}/badge-background`;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["events", eventId] });

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // pour pouvoir rechoisir le même fichier
    if (!file) return;
    const check = badgeBackgroundFileSchema.safeParse(file);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? "Fichier invalide");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const form = new FormData();
      form.set("file", file);
      await api.upload(url, form, { method: "PUT" });
      await refresh();
      toast.success("Fond enregistré");
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? (caught.fieldErrors.file?.[0] ?? caught.message)
          : "Une erreur est survenue.",
      );
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    await api.delete(url);
    await refresh();
    toast.success("Fond retiré");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Fond du badge</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="max-w-sm space-y-2">
          <Label htmlFor={inputId}>
            {event?.badgeBackgroundUrl ? "Remplacer l'image" : "Choisir une image"}
          </Label>
          <Input
            id={inputId}
            type="file"
            accept="image/png,image/jpeg"
            disabled={pending}
            onChange={upload}
          />
          <p className="text-muted-foreground text-sm">
            {pending
              ? "Envoi en cours…"
              : `PNG ou JPEG, ${BADGE_BACKGROUND_SIZE.width} × ${BADGE_BACKGROUND_SIZE.height} px conseillés, 5 Mo maximum.`}
          </p>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
        </div>
        {event?.badgeBackgroundUrl && (
          <ConfirmDialog
            title="Retirer le fond ?"
            description="Les badges redeviennent blancs."
            confirmLabel="Retirer"
            onConfirm={remove}
            trigger={<Button variant="outline" size="sm" />}
          >
            <Trash2Icon aria-hidden />
            Retirer le fond
          </ConfirmDialog>
        )}
      </CardContent>
    </Card>
  );
}
