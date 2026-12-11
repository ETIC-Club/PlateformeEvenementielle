"use client";

// Fenêtre « Nouvel événement » / « Modifier l'événement ».
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Form, useZodForm } from "@/components/form/form";
import { TextField } from "@/components/form/text-field";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createEventSchema, type EventDto } from "@/features/events/schemas";
import { api } from "@/lib/api-client";

// Même schéma que l'API, sauf la date : le champ `datetime-local` donne une heure sans fuseau.
const eventFormSchema = createEventSchema.extend({
  startsAt: z.string().min(1, "La date est requise"),
});

/** Date ISO → valeur d'un champ `datetime-local` (heure du navigateur). */
function toLocalInput(iso: string) {
  const date = new Date(iso);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

type EventFormDialogProps = {
  /** Absent : création. Présent : modification de cet événement. */
  event?: EventDto;
  trigger: ReactElement;
  children: React.ReactNode;
};

export function EventFormDialog({ event, trigger, children }: EventFormDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{event ? "Modifier l'événement" : "Nouvel événement"}</DialogTitle>
        </DialogHeader>
        {/* Remonté à chaque ouverture : le formulaire repart des valeurs actuelles. */}
        <EventForm event={event} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EventForm({ event, onDone }: { event?: EventDto; onDone: () => void }) {
  const queryClient = useQueryClient();
  const form = useZodForm(eventFormSchema, {
    defaultValues: {
      name: event?.name ?? "",
      startsAt: event ? toLocalInput(event.startsAt) : "",
      location: event?.location ?? "",
      description: event?.description ?? "",
    },
  });

  async function save(values: z.output<typeof eventFormSchema>) {
    const body = { ...values, startsAt: new Date(values.startsAt).toISOString() };
    if (event) await api.patch<EventDto>(`/api/events/${event.id}`, body);
    else await api.post<EventDto>("/api/events", body);
    await queryClient.invalidateQueries({ queryKey: ["events"] });
    toast.success(event ? "Événement modifié" : "Événement créé");
    onDone();
  }

  return (
    <Form form={form} onSubmit={save} submitLabel={event ? "Enregistrer" : "Créer"}>
      <TextField form={form} name="name" label="Nom" autoComplete="off" />
      <TextField form={form} name="startsAt" label="Date et heure" type="datetime-local" />
      <TextField form={form} name="location" label="Lieu (facultatif)" />
      <div className="space-y-2">
        <Label htmlFor="event-description">Description (facultatif)</Label>
        <Textarea id="event-description" rows={3} {...form.register("description")} />
        {form.formState.errors.description && (
          <p className="text-destructive text-sm">{form.formState.errors.description.message}</p>
        )}
      </div>
    </Form>
  );
}
