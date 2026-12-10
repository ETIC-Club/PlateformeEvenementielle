"use client";

// Formulaires validés par le MÊME schéma Zod que l'API (features/<x>/schemas.ts) :
//   const form = useZodForm(createEventSchema, { defaultValues: { name: "" } });
//   <Form form={form} onSubmit={(values) => api.post("/api/events", values)} submitLabel="Créer">
//     <TextField form={form} name="name" label="Nom" />
//   </Form>
// Les erreurs de validation de l'API s'affichent sous les champs, les autres dans un bandeau.
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircleIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  useForm,
  type FieldValues,
  type Path,
  type UseFormProps,
  type UseFormReturn,
} from "react-hook-form";
import type { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api-client";

export function useZodForm<TInput extends FieldValues, TOutput>(
  schema: z.ZodType<TOutput, TInput>,
  options?: Omit<UseFormProps<TInput, unknown, TOutput>, "resolver">,
) {
  return useForm<TInput, unknown, TOutput>({ ...options, resolver: zodResolver(schema) });
}

function showError<TInput extends FieldValues, TOutput>(
  form: UseFormReturn<TInput, unknown, TOutput>,
  error: unknown,
) {
  if (!(error instanceof ApiError)) {
    console.error(error);
    form.setError("root", { message: "Une erreur est survenue." });
    return;
  }
  // Messages sous les champs connus du formulaire ; le reste dans le bandeau.
  const fields = Object.keys(form.getValues());
  const general = [...error.formErrors];
  let shownUnderField = false;
  for (const [field, messages] of Object.entries(error.fieldErrors)) {
    if (fields.includes(field)) {
      form.setError(field as Path<TInput>, { message: messages[0] });
      shownUnderField = true;
    } else {
      general.push(...messages);
    }
  }
  if (general.length > 0 || !shownUnderField) {
    form.setError("root", { message: general[0] ?? error.message });
  }
}

type FormProps<TInput extends FieldValues, TOutput> = {
  form: UseFormReturn<TInput, unknown, TOutput>;
  onSubmit: (values: TOutput) => unknown;
  submitLabel: string;
  children: ReactNode;
};

export function Form<TInput extends FieldValues, TOutput>({
  form,
  onSubmit,
  submitLabel,
  children,
}: FormProps<TInput, TOutput>) {
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      showError(form, error);
    }
  });

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {errors.root?.message && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{errors.root.message}</AlertDescription>
        </Alert>
      )}
      {children}
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Envoi en cours…" : submitLabel}
      </Button>
    </form>
  );
}
