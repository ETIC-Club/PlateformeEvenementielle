"use client";

// Aperçu HTML d'un badge. Les positions sont en % de la page, comme dans le PDF.
import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type Ref } from "react";

import { BADGE_PAGE, type BadgeLayout } from "@/features/badges/schemas";
import type { ParticipantDto } from "@/features/participants/schemas";

const PREVIEW_WIDTH = 280;
export const PX_PER_PT = PREVIEW_WIDTH / BADGE_PAGE.widthPt;
/** Un champ numérique vidé vaut NaN, que CSS refuse. */
export const num = (value: number) => (Number.isFinite(value) ? value : 0);
/** Plus petite police du PDF (MIN_FONT_SIZE dans service.ts). */
const MIN_FONT_PT = 6;

/**
 * Comme le PDF : la police rétrécit (jusqu'à 6 pt) pour que le texte tienne dans sa zone,
 * puis « … ». Sans cela, rétrécir une zone coupait le texte à l'écran mais pas sur le badge.
 */
function PreviewText({ text, box }: { text: string; box: BadgeLayout["name"] }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const wanted = num(box.fontSize) * PX_PER_PT;
  const customFamily = box.fontId ? `BadgeFont-${box.fontId}` : null;

  const fit = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const min = MIN_FONT_PT * PX_PER_PT;
    const overflows = () => element.clientWidth > 0 && element.scrollWidth > element.clientWidth;
    let size = wanted;
    element.style.fontSize = `${size}px`;
    if (overflows()) {
      size = Math.max(min, (wanted * element.clientWidth) / element.scrollWidth);
      element.style.fontSize = `${size}px`;
    }
    // La largeur des lettres n'est pas exactement proportionnelle à la police : on affine.
    while (overflows() && size > min) {
      size = Math.max(min, size - 0.25);
      element.style.fontSize = `${size}px`;
    }
  }, [wanted]);

  // Après chaque rendu (texte, largeur, police)…
  useLayoutEffect(fit);
  useEffect(() => {
    if (!customFamily || !text) return;
    let active = true;
    void document.fonts.load(`12px "${customFamily}"`, text).then(
      () => {
        if (active) fit();
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [customFamily, fit, text]);
  // …et quand l'élément change de taille : l'onglet « Design du badge » est monté caché (taille 0).
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit]);

  return (
    <p
      ref={ref}
      className="absolute overflow-hidden text-ellipsis whitespace-nowrap"
      style={{
        left: `${num(box.x)}%`,
        top: `${num(box.y)}%`,
        width: `${num(box.width)}%`,
        fontSize: wanted,
        fontFamily: customFamily
          ? `"${customFamily}", Helvetica, Arial, sans-serif`
          : "Helvetica, Arial, sans-serif",
        fontWeight: !customFamily && box.bold ? 700 : 400,
        lineHeight: 1,
        textAlign: box.align,
        color: `#${box.color}`,
      }}
    >
      {text}
    </p>
  );
}

export function BadgePreview({
  layout,
  fontsUrl,
  backgroundUrl,
  sample,
  ref,
  children,
}: {
  layout: BadgeLayout;
  fontsUrl: string;
  backgroundUrl?: string | null;
  /** Participant montré en exemple (le premier de la liste). */
  sample?: ParticipantDto;
  /** Pour mesurer la page (glisser-déposer). */
  ref?: Ref<HTMLDivElement>;
  /** Calque posé par-dessus l'aperçu (poignées de l'éditeur). */
  children?: ReactNode;
}) {
  const texts = [
    ["name", sample ? `${sample.firstName} ${sample.lastName}` : "Prénom Nom"],
    ["organization", sample?.organization || "Organisation"],
    ["jobTitle", sample?.jobTitle || "Poste"],
  ] as const;
  const fontIds = new Set(
    texts.flatMap(([key]) => {
      const box = layout[key];
      return box.visible && box.fontId ? [box.fontId] : [];
    }),
  );
  const qrStyle = {
    left: `${num(layout.qr.x)}%`,
    top: `${num(layout.qr.y)}%`,
    width: `${num(layout.qr.size)}%`,
  };

  return (
    <div
      ref={ref}
      role="img"
      aria-label="Aperçu du badge"
      className="ring-border relative mx-auto overflow-hidden rounded-md bg-white shadow-sm ring-1"
      style={{
        width: PREVIEW_WIDTH,
        aspectRatio: `${BADGE_PAGE.widthMm} / ${BADGE_PAGE.heightMm}`,
      }}
    >
      {Array.from(fontIds, (id) => (
        <style key={id}>
          {`@font-face { font-family: "BadgeFont-${id}"; src: url("${fontsUrl}/${id}"); }`}
        </style>
      ))}
      {backgroundUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={backgroundUrl} alt="" className="absolute inset-0 size-full" />
      )}
      {sample ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/participants/${sample.id}/qr`}
          alt=""
          className="absolute"
          style={qrStyle}
        />
      ) : (
        <div
          className="absolute flex aspect-square items-center justify-center bg-neutral-200 text-neutral-600"
          style={qrStyle}
        >
          QR
        </div>
      )}
      {texts.map(([key, text]) =>
        layout[key].visible ? <PreviewText key={key} text={text} box={layout[key]} /> : null,
      )}
      {children}
    </div>
  );
}
