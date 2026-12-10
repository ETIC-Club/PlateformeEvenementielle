"use client";

import { useId, type ComponentProps } from "react";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TextFieldProps<TInput extends FieldValues, TOutput> = Omit<
  ComponentProps<typeof Input>,
  "name" | "form"
> & {
  form: UseFormReturn<TInput, unknown, TOutput>;
  name: Path<TInput>;
  label: string;
};

/** Label + champ + message d'erreur Zod, reliés pour les lecteurs d'écran. */
export function TextField<TInput extends FieldValues, TOutput>({
  form,
  name,
  label,
  ...props
}: TextFieldProps<TInput, TOutput>) {
  const id = useId();
  const { error } = form.getFieldState(name, form.formState);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
        {...form.register(name)}
      />
      {error && (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error.message}
        </p>
      )}
    </div>
  );
}
