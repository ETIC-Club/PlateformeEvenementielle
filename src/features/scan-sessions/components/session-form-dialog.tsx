"use client";

// Fenêtre « Nouvelle session » / « Modifier la session » (nom et type).
import { useQueryClient } from "@tanstack/react-query";
import { useId, useState, type ReactElement, type ReactNode } from "react";
import { Controller } from "react-hook-form";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createScanSessionSchema,
  type CreateScanSessionInput,
  type ScanSessionDto,
} from "@/features/scan-sessions/schemas";
import { api } from "@/lib/api-client";
import { SCAN_SESSION_TYPE_LABELS, SCAN_SESSION_TYPES } from "@/lib/constants";

const TYPE_ITEMS = SCAN_SESSION_TYPES.map((value) => ({
  value,
  label: SCAN_SESSION_TYPE_LABELS[value],
}));

type SessionFormDialogProps = {
  eventId: string;
  /** Absent : création. Présent : modification. */
  session?: ScanSessionDto;
  trigger: ReactElement;
  children: ReactNode;
};

export function SessionFormDialog({ eventId, session, trigger, children }: SessionFormDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{session ? "Modifier la session" : "Nouvelle session"}</DialogTitle>
        </DialogHeader>
        <SessionForm eventId={eventId} session={session} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function SessionForm({
  eventId,
  session,
  onDone,
}: {
  eventId: string;
  session?: ScanSessionDto;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const typeId = useId();
  const form = useZodForm(createScanSessionSchema, {
    defaultValues: { name: session?.name ?? "", type: session?.type ?? "entrance" },
  });

  async function save(values: CreateScanSessionInput) {
    if (session) await api.patch(`/api/scan-sessions/${session.id}`, values);
    else await api.post(`/api/events/${eventId}/scan-sessions`, values);
    await queryClient.invalidateQueries({ queryKey: ["events"] });
    toast.success(session ? "Session modifiée" : "Session créée");
    onDone();
  }

  return (
    <Form form={form} onSubmit={save} submitLabel={session ? "Enregistrer" : "Créer"}>
      <TextField
        form={form}
        name="name"
        label="Nom"
        placeholder="Entrée principale, Déjeuner…"
        autoComplete="off"
      />
      <div className="space-y-2">
        <Label htmlFor={typeId}>Type</Label>
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <Select items={TYPE_ITEMS} value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id={typeId} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPE_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
    </Form>
  );
}
