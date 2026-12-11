"use client";

// Fenêtres « Ajouter un compte » et « Nouveau mot de passe ».
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactElement, type ReactNode } from "react";
import { Controller } from "react-hook-form";
import { toast } from "sonner";

import { Form, useZodForm } from "@/components/form/form";
import { TextField } from "@/components/form/text-field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { createUserSchema, type CreateUserInput, type UserDto } from "@/features/users/schemas";
import { api } from "@/lib/api-client";
import { ROLE_LABELS, ROLES } from "@/lib/permissions";

const ROLE_ITEMS = ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }));
const passwordFormSchema = createUserSchema.pick({ password: true });

type TriggerProps = { trigger: ReactElement; children: ReactNode };

export function CreateUserDialog({ trigger, children }: TriggerProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nouveau compte</DialogTitle>
          <DialogDescription>
            La personne se connectera avec cet identifiant et ce mot de passe.
          </DialogDescription>
        </DialogHeader>
        <CreateUserForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateUserForm({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const roleId = useId();
  const form = useZodForm(createUserSchema, {
    defaultValues: { name: "", username: "", password: "", role: "agent" },
  });

  async function save(values: CreateUserInput) {
    await api.post("/api/users", values);
    await queryClient.invalidateQueries({ queryKey: ["users"] });
    toast.success("Compte créé");
    onDone();
  }

  return (
    <Form form={form} onSubmit={save} submitLabel="Créer">
      <TextField form={form} name="name" label="Nom" autoComplete="off" />
      <TextField
        form={form}
        name="username"
        label="Identifiant"
        placeholder="3 à 32 caractères, sans espace"
        autoComplete="off"
        autoCapitalize="none"
      />
      <TextField
        form={form}
        name="password"
        label="Mot de passe (8 caractères minimum)"
        type="password"
        autoComplete="new-password"
      />
      <div className="space-y-2">
        <Label htmlFor={roleId}>Rôle</Label>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <Select items={ROLE_ITEMS} value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id={roleId} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLE_ITEMS.map((item) => (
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

export function PasswordDialog({
  user,
  isSelf,
  trigger,
  children,
}: TriggerProps & { user: UserDto; isSelf: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouveau mot de passe pour {user.name}</DialogTitle>
          <DialogDescription>
            {isSelf
              ? "C'est votre compte : vous devrez vous reconnecter."
              : "La personne sera déconnectée et devra se reconnecter."}
          </DialogDescription>
        </DialogHeader>
        <PasswordForm user={user} isSelf={isSelf} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PasswordForm({
  user,
  isSelf,
  onDone,
}: {
  user: UserDto;
  isSelf: boolean;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const form = useZodForm(passwordFormSchema, { defaultValues: { password: "" } });

  async function save({ password }: { password: string }) {
    await api.patch(`/api/users/${user.id}`, { password });
    if (isSelf) {
      // Le serveur a fermé toutes les sessions du compte, y compris celle-ci.
      toast.success("Mot de passe changé : reconnectez-vous");
      queryClient.clear();
      router.replace("/login");
      router.refresh();
      return;
    }
    toast.success("Mot de passe enregistré");
    onDone();
  }

  return (
    <Form form={form} onSubmit={save} submitLabel="Enregistrer">
      <TextField
        form={form}
        name="password"
        label="Mot de passe (8 caractères minimum)"
        type="password"
        autoComplete="new-password"
      />
    </Form>
  );
}
