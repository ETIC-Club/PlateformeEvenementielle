"use client";

// Confirmation de suppression d'un événement (et de tout ce qui en dépend).
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement, type ReactNode } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { api, ApiError } from "@/lib/api-client";

type DeleteEventDialogProps = {
  event: { id: string; name: string; participantsCount?: number };
  trigger: ReactElement;
  children: ReactNode;
  /** Appelé après la suppression (ex. revenir à la liste). */
  onDeleted?: () => void;
};

export function DeleteEventDialog({ event, trigger, children, onDeleted }: DeleteEventDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const queryClient = useQueryClient();

  async function remove() {
    setPending(true);
    try {
      await api.delete(`/api/events/${event.id}`);
      toast.success("Événement supprimé");
      setOpen(false);
      onDeleted?.();
      await queryClient.invalidateQueries({ queryKey: ["events", "list"] });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  const registered = event.participantsCount;
  const participants =
    registered === undefined
      ? "Ses participants"
      : registered === 1
        ? "Son participant"
        : `Ses ${registered} participants`;
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={trigger}>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer « {event.name} » ?</AlertDialogTitle>
          <AlertDialogDescription>
            {participants}, ses sessions de scan et ses scans seront aussi supprimés. Cette action
            est définitive.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={pending} onClick={remove}>
            Supprimer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
