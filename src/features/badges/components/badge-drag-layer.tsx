"use client";

// Calque posé sur l'aperçu du badge : on glisse le QR et les textes pour les placer (souris ou
// doigt), une poignée change la taille du QR ou la largeur d'un texte, et les flèches du clavier
// affinent. Tout reste en % de la page : ce sont les valeurs des champs du formulaire.
import { useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

import { num, PX_PER_PT } from "@/features/badges/components/badge-preview";
import { BADGE_PAGE, type BadgeLayout } from "@/features/badges/schemas";
import { cn } from "@/lib/utils";

export type LayoutKey = "qr" | "name" | "organization" | "jobTitle";
/** Valeurs qu'un geste peut changer, en % de la page. */
export type LayoutPatch = { x?: number; y?: number; size?: number; width?: number };

const TEXT_KEYS = ["name", "organization", "jobTitle"] as const;
const LABELS: Record<LayoutKey, string> = {
  qr: "QR code",
  name: "Nom",
  organization: "Organisation",
  jobTitle: "Poste",
};

/** Hauteur d'un QR carré en % de la hauteur de la page, par % de largeur (la page n'est pas carrée). */
const QR_HEIGHT_PER_WIDTH = BADGE_PAGE.widthMm / BADGE_PAGE.heightMm;
/** Mêmes minimums que `badgeLayoutSchema`. */
const QR_MIN_SIZE = 20;
const TEXT_MIN_WIDTH = 5;
/** Aimantation sur l'axe vertical central, en % de la largeur. */
const SNAP = 1.5;
const NUDGE = 0.5;
const NUDGE_BIG = 5;
/** Zone cliquable minimale d'un texte, en px : un texte de 8 pt ne fait que 8 px de haut. */
const MIN_HIT_HEIGHT = 20;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Le plus petit des deux si `min` ne tient pas : le minimum du schéma l'emporte. */
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
const roundTenth = (value: number) => Math.round(value * 10) / 10;
/** Plus grande valeur admise au dixième près, avec une marge : le schéma refuse x + largeur > 100. */
const limit = (value: number) => Math.floor(value * 10 - 0.1) / 10;

/** Position et taille d'un élément, en % de la page (pour un texte : la hauteur d'une ligne). */
function boxOf(layout: BadgeLayout, key: LayoutKey) {
  if (key === "qr") {
    const width = num(layout.qr.size);
    return { x: num(layout.qr.x), y: num(layout.qr.y), width, height: width * QR_HEIGHT_PER_WIDTH };
  }
  const text = layout[key];
  return {
    x: num(text.x),
    y: num(text.y),
    width: num(text.width),
    height: (num(text.fontSize) / BADGE_PAGE.heightPt) * 100,
  };
}
type Box = ReturnType<typeof boxOf>;

type Gesture = {
  key: LayoutKey;
  kind: "move" | "resize";
  /** Pointeur au départ (px) et taille de la page (px). */
  pointer: { x: number; y: number };
  page: { width: number; height: number };
  start: Box;
};

function moved(gesture: Gesture, event: { clientX: number; clientY: number }) {
  const { start } = gesture;
  const dx = ((event.clientX - gesture.pointer.x) / gesture.page.width) * 100;
  const dy = ((event.clientY - gesture.pointer.y) / gesture.page.height) * 100;
  const maxX = limit(100 - start.width);
  let x = clamp(start.x + dx, 0, maxX);
  const snapped = Math.abs(x + start.width / 2 - 50) < SNAP;
  if (snapped) x = clamp(50 - start.width / 2, 0, maxX);
  const y = clamp(start.y + dy, 0, limit(100 - start.height));
  return { patch: { x: roundTenth(x), y: roundTenth(y) }, snapped };
}

function resized(gesture: Gesture, event: { clientX: number }): LayoutPatch {
  const { start } = gesture;
  const dx = ((event.clientX - gesture.pointer.x) / gesture.page.width) * 100;
  if (gesture.key === "qr") {
    // Le QR est carré : il doit tenir à droite et en bas.
    const room = Math.min(100 - start.x, (100 - start.y) / QR_HEIGHT_PER_WIDTH);
    return { size: roundTenth(clamp(start.width + dx, QR_MIN_SIZE, limit(room))) };
  }
  return { width: roundTenth(clamp(start.width + dx, TEXT_MIN_WIDTH, limit(100 - start.x))) };
}

export function BadgeDragLayer({
  layout,
  pageRef,
  selected,
  onSelect,
  onChange,
}: {
  layout: BadgeLayout;
  /** L'aperçu qui porte ce calque : sa taille à l'écran convertit les pixels en %. */
  pageRef: RefObject<HTMLDivElement | null>;
  selected: LayoutKey | null;
  onSelect: (key: LayoutKey | null) => void;
  onChange: (key: LayoutKey, patch: LayoutPatch) => void;
}) {
  const gesture = useRef<Gesture | null>(null);
  /** Vrai quand l'élément déplacé est aimanté au centre : on affiche le guide. */
  const [centered, setCentered] = useState(false);

  function begin(event: PointerEvent<HTMLElement>, key: LayoutKey, kind: Gesture["kind"]) {
    const page = pageRef.current?.getBoundingClientRect();
    if (!page || page.width === 0 || event.button !== 0) return;
    event.stopPropagation(); // la poignée ne doit pas aussi lancer un déplacement
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect(key);
    gesture.current = {
      key,
      kind,
      pointer: { x: event.clientX, y: event.clientY },
      page: { width: page.width, height: page.height },
      start: boxOf(layout, key),
    };
  }

  function track(event: PointerEvent<HTMLElement>) {
    const current = gesture.current;
    if (!current) return;
    if (current.kind === "resize") {
      onChange(current.key, resized(current, event));
      return;
    }
    const { patch, snapped } = moved(current, event);
    setCentered(snapped);
    onChange(current.key, patch);
  }

  function finish() {
    gesture.current = null;
    setCentered(false);
  }

  function nudge(event: KeyboardEvent<HTMLElement>, key: LayoutKey) {
    const direction = ARROWS[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? NUDGE_BIG : NUDGE;
    const box = boxOf(layout, key);
    onChange(key, {
      x: roundTenth(clamp(box.x + direction[0] * step, 0, limit(100 - box.width))),
      y: roundTenth(clamp(box.y + direction[1] * step, 0, limit(100 - box.height))),
    });
  }

  const keys: LayoutKey[] = ["qr", ...TEXT_KEYS.filter((key) => layout[key].visible)];

  return (
    <>
      {/* Un clic dans le vide ne sélectionne plus rien. */}
      <div
        aria-hidden
        className="absolute inset-0 select-none"
        onPointerDown={() => onSelect(null)}
      />
      {centered && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-sky-500"
        />
      )}
      {keys.map((key) => {
        const box = boxOf(layout, key);
        const active = selected === key;
        const isQr = key === "qr";
        return (
          <div
            key={key}
            role="button"
            tabIndex={0}
            aria-pressed={active}
            aria-label={`${LABELS[key]} : glisser pour le déplacer, ou flèches du clavier`}
            onPointerDown={(event) => begin(event, key, "move")}
            onPointerMove={track}
            onPointerUp={finish}
            onPointerCancel={finish}
            onKeyDown={(event) => nudge(event, key)}
            onFocus={() => onSelect(key)}
            className={cn(
              "absolute cursor-grab touch-none outline outline-sky-500/70 outline-dashed select-none hover:outline-sky-600 focus-visible:outline-2 focus-visible:outline-sky-600 focus-visible:outline-solid active:cursor-grabbing",
              active && "z-10 bg-sky-500/10 outline-2 outline-sky-600 outline-solid",
            )}
            style={{
              left: `${box.x}%`,
              top: `${box.y}%`,
              width: `${box.width}%`,
              ...(isQr
                ? { aspectRatio: "1" }
                : { height: Math.max(num(layout[key].fontSize) * PX_PER_PT, MIN_HIT_HEIGHT) }),
            }}
          >
            {active && (
              <span
                aria-hidden
                onPointerDown={(event) => begin(event, key, "resize")}
                className={cn(
                  "absolute flex size-6 touch-none items-center justify-center",
                  isQr
                    ? "-right-3 -bottom-3 cursor-nwse-resize"
                    : "top-1/2 -right-3 -translate-y-1/2 cursor-ew-resize",
                )}
              >
                <span className="size-3 rounded-full border-2 border-white bg-sky-600 shadow-sm" />
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}
