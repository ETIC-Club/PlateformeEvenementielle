"use client";

// Mise en page des badges : on glisse les éléments sur l'aperçu ou on tape les valeurs dans
// les champs (les deux modifient le même formulaire). « Enregistrer » envoie l'objet complet ;
// « Revenir au défaut » efface la mise en page de l'événement.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcwIcon } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent } from "react";
import { Controller, useWatch, type Path, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ErrorState, LoadingState } from "@/components/common/state-views";
import { Form, useZodForm } from "@/components/form/form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  BadgeDragLayer,
  type LayoutKey,
  type LayoutPatch,
} from "@/features/badges/components/badge-drag-layer";
import { BadgePreview } from "@/features/badges/components/badge-preview";
import {
  badgeFontFileSchema,
  badgeLayoutSchema,
  DEFAULT_BADGE_LAYOUT,
  type BadgeFontDto,
  type BadgeLayout,
  type BadgeLayoutDto,
} from "@/features/badges/schemas";
import type { EventDto } from "@/features/events/schemas";
import type { ParticipantDto } from "@/features/participants/schemas";
import { api, ApiError } from "@/lib/api-client";

type LayoutForm = UseFormReturn<z.input<typeof badgeLayoutSchema>, unknown, BadgeLayout>;

const TEXT_ELEMENTS = [
  { key: "name", label: "Nom (prénom et nom)" },
  { key: "organization", label: "Organisation" },
  { key: "jobTitle", label: "Poste" },
] as const;

const ALIGN_ITEMS = [
  { value: "left", label: "À gauche" },
  { value: "center", label: "Centré" },
  { value: "right", label: "À droite" },
];

export function LayoutEditor({ eventId }: { eventId: string }) {
  const query = useQuery({
    queryKey: ["events", eventId, "badge-layout"],
    queryFn: ({ signal }) =>
      api.get<BadgeLayoutDto>(`/api/events/${eventId}/badge-layout`, undefined, signal),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Mise en page</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <LoadingState />
        ) : !query.data ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <LayoutFields key={eventId} eventId={eventId} initial={query.data} />
        )}
      </CardContent>
    </Card>
  );
}

function LayoutFields({ eventId, initial }: { eventId: string; initial: BadgeLayoutDto }) {
  const queryClient = useQueryClient();
  const form = useZodForm(badgeLayoutSchema, { defaultValues: initial.layout });
  const layout = useWatch({ control: form.control }) as BadgeLayout;
  const previewRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<LayoutKey | null>(null);
  const fontsUrl = `/api/events/${eventId}/badge-fonts`;
  const fontsKey = ["events", eventId, "badge-fonts"];
  const fonts = useQuery({
    queryKey: fontsKey,
    queryFn: ({ signal }) => api.get<BadgeFontDto[]>(fontsUrl, undefined, signal),
  });
  const fontItems = [
    { value: "default", label: "Helvetica" },
    ...(fonts.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
  ];
  const fontInputId = useId();
  const [uploadingFont, setUploadingFont] = useState(false);
  const [fontError, setFontError] = useState<string | null>(null);
  const { data: event } = useQuery({
    queryKey: ["events", eventId],
    queryFn: ({ signal }) => api.get<EventDto>(`/api/events/${eventId}`, undefined, signal),
  });
  const participants = useQuery({
    queryKey: ["events", eventId, "participants", { page: 1, q: "" }],
    queryFn: ({ signal }) =>
      api.getPage<ParticipantDto>(
        `/api/events/${eventId}/participants`,
        { page: 1, q: "" },
        signal,
      ),
  });
  const url = `/api/events/${eventId}/badge-layout`;
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["events", eventId, "badge-layout"] });

  /** Un geste sur l'aperçu écrit dans les mêmes champs que le formulaire. */
  function applyGesture(key: LayoutKey, patch: LayoutPatch) {
    const names: Path<BadgeLayout>[] = [];
    for (const [field, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      const name = `${key}.${field}` as Path<BadgeLayout>;
      form.setValue(name, value as never, { shouldDirty: true });
      names.push(name);
    }
    void form.trigger(names); // efface une erreur devenue fausse
  }

  async function save(values: BadgeLayout) {
    await api.put(url, values);
    await refresh();
    form.reset(values);
    toast.success("Mise en page enregistrée");
  }

  async function restoreDefault() {
    await api.delete(url);
    await refresh();
    form.reset(DEFAULT_BADGE_LAYOUT);
    toast.success("Mise en page par défaut rétablie");
  }

  async function uploadFont(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const result = badgeFontFileSchema.safeParse(file);
    if (!result.success) {
      setFontError(result.error.issues[0]?.message ?? "Fichier invalide");
      return;
    }

    setFontError(null);
    setUploadingFont(true);
    try {
      const body = new FormData();
      body.set("file", result.data);
      await api.upload(fontsUrl, body);
      await queryClient.invalidateQueries({ queryKey: fontsKey });
      toast.success("Police ajoutée");
    } catch (error) {
      setFontError(
        error instanceof ApiError
          ? (error.fieldErrors.file?.[0] ?? error.message)
          : "Impossible d’ajouter la police.",
      );
    } finally {
      setUploadingFont(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <div className="lg:sticky lg:top-4 lg:self-start">
        <BadgePreview
          ref={previewRef}
          layout={layout}
          fontsUrl={fontsUrl}
          backgroundUrl={event?.badgeBackgroundUrl}
          sample={participants.data?.items[0]}
        >
          <BadgeDragLayer
            layout={layout}
            pageRef={previewRef}
            selected={selected}
            onSelect={setSelected}
            onChange={applyGesture}
          />
        </BadgePreview>
        <p className="text-muted-foreground mt-2 text-center text-sm">
          Glissez le QR et les textes pour les placer. La poignée change la taille du QR ou la
          largeur d&apos;un texte. Flèches du clavier pour affiner (Maj : plus vite).
        </p>
      </div>

      <div className="space-y-3">
        <div className="max-w-sm space-y-2">
          <Label htmlFor={fontInputId}>Ajouter une police</Label>
          <Input
            id={fontInputId}
            type="file"
            accept=".ttf"
            onChange={uploadFont}
            disabled={uploadingFont}
          />
          <p className="text-muted-foreground text-xs">
            {uploadingFont
              ? "Envoi en cours…"
              : "Police statique TTF, 2 Mo maximum. Importez chaque graisse séparément."}
          </p>
          {fontError && (
            <p role="alert" className="text-destructive text-sm">
              {fontError}
            </p>
          )}
          {fonts.isError && <ErrorState error={fonts.error} onRetry={() => fonts.refetch()} />}
        </div>
        <Form form={form} onSubmit={save} submitLabel="Enregistrer la mise en page">
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">QR code</legend>
            <div className="grid grid-cols-3 gap-2">
              <NumberField form={form} name="qr.x" label="Gauche %" />
              <NumberField form={form} name="qr.y" label="Haut %" />
              <NumberField form={form} name="qr.size" label="Taille %" />
            </div>
          </fieldset>
          {TEXT_ELEMENTS.map(({ key, label }) => (
            <TextElementFields
              key={key}
              form={form}
              element={key}
              label={label}
              visible={layout[key].visible}
              fontItems={fontItems}
              customFontSelected={Boolean(layout[key].fontId)}
            />
          ))}
        </Form>
        <ConfirmDialog
          title="Revenir à la mise en page par défaut ?"
          description="Vos réglages de positions, tailles et couleurs pour cet événement sont effacés."
          confirmLabel="Revenir au défaut"
          onConfirm={restoreDefault}
          trigger={
            <Button
              variant="outline"
              className="w-full"
              disabled={initial.isDefault && !form.formState.isDirty}
            />
          }
        >
          <RotateCcwIcon aria-hidden />
          Revenir au défaut
        </ConfirmDialog>
      </div>
    </div>
  );
}

function TextElementFields({
  form,
  element,
  label,
  visible,
  fontItems,
  customFontSelected,
}: {
  form: LayoutForm;
  element: (typeof TEXT_ELEMENTS)[number]["key"];
  label: string;
  visible: boolean;
  fontItems: { value: string; label: string }[];
  customFontSelected: boolean;
}) {
  const alignId = useId();
  const colorId = useId();
  const fontId = useId();
  return (
    <fieldset className="space-y-2 border-t pt-3">
      <legend className="sr-only">{label}</legend>
      <div className="flex items-center justify-between gap-2">
        <p aria-hidden className="font-medium">
          {label}
        </p>
        <Controller
          control={form.control}
          name={`${element}.visible`}
          render={({ field }) => (
            <Switch
              checked={field.value}
              onCheckedChange={field.onChange}
              aria-label={`Afficher : ${label}`}
            />
          )}
        />
      </div>
      {visible && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <NumberField form={form} name={`${element}.x`} label="Gauche %" />
            <NumberField form={form} name={`${element}.y`} label="Haut %" />
            <NumberField form={form} name={`${element}.width`} label="Largeur %" />
            <NumberField form={form} name={`${element}.fontSize`} label="Taille (pt)" />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 space-y-1">
              <Label htmlFor={fontId} className="text-xs">
                Police
              </Label>
              <Controller
                control={form.control}
                name={`${element}.fontId`}
                render={({ field }) => (
                  <Select
                    items={fontItems}
                    value={field.value ?? "default"}
                    onValueChange={(value) => field.onChange(value === "default" ? null : value)}
                  >
                    <SelectTrigger id={fontId} className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {fontItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={colorId} className="text-xs">
                Couleur
              </Label>
              <Controller
                control={form.control}
                name={`${element}.color`}
                render={({ field }) => (
                  // Le champ couleur donne « #rrggbb » ; l'API veut la valeur sans « # ».
                  <input
                    id={colorId}
                    type="color"
                    value={`#${field.value}`}
                    onChange={(e) => field.onChange(e.target.value.slice(1))}
                    className="border-input block h-8 w-14 cursor-pointer rounded-lg border bg-transparent p-1"
                  />
                )}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={alignId} className="text-xs">
                Alignement
              </Label>
              <Controller
                control={form.control}
                name={`${element}.align`}
                render={({ field }) => (
                  <Select items={ALIGN_ITEMS} value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={alignId} className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ALIGN_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <Controller
              control={form.control}
              name={`${element}.bold`}
              render={({ field }) => (
                <label className="flex h-8 items-center gap-2">
                  <Checkbox
                    checked={!customFontSelected && field.value}
                    onCheckedChange={field.onChange}
                    disabled={customFontSelected}
                  />
                  Gras
                </label>
              )}
            />
          </div>
        </>
      )}
    </fieldset>
  );
}

function NumberField({
  form,
  name,
  label,
}: {
  form: LayoutForm;
  name: Path<BadgeLayout>;
  label: string;
}) {
  const id = useId();
  const { error } = form.getFieldState(name, form.formState);
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        step="any"
        inputMode="decimal"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...form.register(name, { valueAsNumber: true })}
      />
      {error && (
        <p id={`${id}-error`} className="text-destructive text-xs">
          {error.message}
        </p>
      )}
    </div>
  );
}
