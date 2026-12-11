// Aperçu HTML d'un badge. Les positions sont en % de la page, comme dans le PDF.
import { BADGE_PAGE, type BadgeLayout } from "@/features/badges/schemas";
import type { ParticipantDto } from "@/features/participants/schemas";

const PREVIEW_WIDTH = 280;
const PX_PER_PT = PREVIEW_WIDTH / BADGE_PAGE.widthPt;
/** Un champ numérique vidé vaut NaN, que CSS refuse. */
const num = (value: number) => (Number.isFinite(value) ? value : 0);

export function BadgePreview({
  layout,
  backgroundUrl,
  sample,
}: {
  layout: BadgeLayout;
  backgroundUrl?: string | null;
  /** Participant montré en exemple (le premier de la liste). */
  sample?: ParticipantDto;
}) {
  const texts = [
    ["name", sample ? `${sample.firstName} ${sample.lastName}` : "Prénom Nom"],
    ["organization", sample?.organization || "Organisation"],
    ["jobTitle", sample?.jobTitle || "Poste"],
  ] as const;
  const qrStyle = {
    left: `${num(layout.qr.x)}%`,
    top: `${num(layout.qr.y)}%`,
    width: `${num(layout.qr.size)}%`,
  };

  return (
    <div
      role="img"
      aria-label="Aperçu du badge"
      className="relative mx-auto overflow-hidden rounded-md border bg-white shadow-sm"
      style={{
        width: PREVIEW_WIDTH,
        aspectRatio: `${BADGE_PAGE.widthMm} / ${BADGE_PAGE.heightMm}`,
      }}
    >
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
      {texts.map(([key, text]) => {
        const box = layout[key];
        if (!box.visible) return null;
        return (
          <p
            key={key}
            className="absolute overflow-hidden whitespace-nowrap"
            style={{
              left: `${num(box.x)}%`,
              top: `${num(box.y)}%`,
              width: `${num(box.width)}%`,
              fontSize: num(box.fontSize) * PX_PER_PT,
              fontFamily: "Helvetica, Arial, sans-serif", // la police du PDF
              fontWeight: box.bold ? 700 : 400,
              lineHeight: 1,
              textAlign: box.align,
              color: `#${box.color}`,
            }}
          >
            {text}
          </p>
        );
      })}
    </div>
  );
}
