"use client";

// Fenêtre « Ajouter un participant » / « Modifier le participant ».
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement, type ReactNode } from "react";
import { toast } from "sonner";

import { Form, useZodForm } from "@/components/form/form";
import { TextField } from "@/components/form/text-field";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  createParticipantSchema,
  type CreateParticipantInput,
  type ParticipantDto,
} from "@/features/participants/schemas";
import { api } from "@/lib/api-client";

type ParticipantFormDialogProps = {
  eventId: string;
  /** Absent : ajout. Présent : modification. */
  participant?: ParticipantDto;
  trigger: ReactElement;
  children: ReactNode;
};

export function ParticipantFormDialog({
  eventId,
  participant,
  trigger,
  children,
}: ParticipantFormDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {participant ? "Modifier le participant" : "Ajouter un participant"}
          </DialogTitle>
        </DialogHeader>
        <ParticipantForm
          eventId={eventId}
          participant={participant}
          onDone={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function ParticipantForm({
  eventId,
  participant,
  onDone,
}: {
  eventId: string;
  participant?: ParticipantDto;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useZodForm(createParticipantSchema, {
    defaultValues: {
      firstName: participant?.firstName ?? "",
      lastName: participant?.lastName ?? "",
      email: participant?.email ?? "",
      phone: participant?.phone ?? "",
      organization: participant?.organization ?? "",
      jobTitle: participant?.jobTitle ?? "",
    },
  });

  async function save(values: CreateParticipantInput) {
    if (participant) await api.patch(`/api/participants/${participant.id}`, values);
    else await api.post(`/api/events/${eventId}/participants`, values);
    await queryClient.invalidateQueries({ queryKey: ["events"] });
    toast.success(participant ? "Participant modifié" : "Participant ajouté");
    onDone();
  }

  return (
    <Form form={form} onSubmit={save} submitLabel={participant ? "Enregistrer" : "Ajouter"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField form={form} name="firstName" label="Prénom" autoComplete="off" />
        <TextField form={form} name="lastName" label="Nom" autoComplete="off" />
      </div>
      <TextField form={form} name="email" label="Email" type="email" autoComplete="off" />
      <TextField form={form} name="phone" label="Téléphone (facultatif)" type="tel" />
      <TextField form={form} name="organization" label="Organisation (facultatif)" />
      <TextField form={form} name="jobTitle" label="Fonction (facultatif)" />
    </Form>
  );
}
