import { CookingPot } from "lucide-react";
import { grams, num, weight, type T } from "./ui";

export type Kind = "unserved" | "plate";

// A plate with food left on it, drawn to match the Lucide set.
const PlateLeft = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" />
    <path d="M7 12.5h10a5 5 0 0 1-10 0Z" fill="currentColor" />
  </svg>
);

/** The empty plate from the app icon as a one-color line icon. */
export const CleanPlate = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="10"
      fill="white"
      stroke="currentColor"
      strokeWidth="2"
    />
    <circle cx="8.6" cy="9.8" r="1.7" fill="currentColor" />
    <circle cx="15.4" cy="9.8" r="1.7" fill="currentColor" />
    <path
      d="M7.4 13.8a5 5 0 0 0 9.2 0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export function KindIcon({ kind }: { kind: Kind }) {
  return (
    <span className={"kindIcon " + kind} aria-hidden="true">
      {kind === "plate" ? <PlateLeft /> : <CookingPot />}
    </span>
  );
}

const kinds = ["unserved", "plate"] as const;
export const kindName = (kind: Kind, t: T) =>
  kind === "plate" ? t("餐盤剩食", "Plate waste") : t("未供應", "Unserved");

// One decimal is enough beside an exact total, and keeps both on one line.
const short = (g: number) => (g >= 1000 ? num(g / 1000) + " kg" : weight(g));

/** Two shares of one total, never served first, with both weights written out. */
export function Split({
  unserved,
  plate,
  share = 1,
  t,
}: Record<Kind, number> & { share?: number; t: T }) {
  const amount = { unserved, plate };
  return (
    <span className="split">
      <span className="splitBar" style={{ width: 100 * share + "%" }}>
        {kinds.map((kind) =>
          amount[kind] > 0 ? (
            <i
              key={kind}
              className={kind}
              style={{ flex: `${amount[kind]} 1 0` }}
            />
          ) : null,
        )}
      </span>
      {kinds.map((kind) => (
        <span key={kind} className="splitShare">
          <i className={kind} />
          {kindName(kind, t)} {short(amount[kind])}
        </span>
      ))}
    </span>
  );
}

/** Bars from one baseline, each with its label and value written out. */
export function Compare({
  rows,
  className = "",
}: {
  rows: { label: string; value: number; text: string; tone?: string }[];
  className?: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <div className={"compare " + className}>
      {rows.map((row) => (
        <div key={row.label} className={row.tone}>
          <span>
            {row.label} <b>{row.text}</b>
          </span>
          <i
            aria-hidden="true"
            style={{ width: (100 * row.value) / max + "%" }}
          />
        </div>
      ))}
    </div>
  );
}

const RADIUS = 72;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 5;

/** The average diner's waste drawn as leftovers around a plate. */
export function WastePlate({
  unserved,
  plate,
  t,
}: Record<Kind, number> & { t: T }) {
  const total = unserved + plate;
  const both = unserved > 0 && plate > 0;
  const arcs = kinds.map((kind) => {
    const share = total ? (kind === "plate" ? plate : unserved) / total : 0;
    return { kind, share, start: kind === "plate" ? 1 - share : 0 };
  });
  return (
    <svg
      viewBox="0 0 200 200"
      className="wastePlate"
      role="img"
      aria-label={t(
        `每人合計 ${grams(total)} 公克：未供應 ${grams(unserved)}，餐盤剩食 ${grams(plate)}`,
        `${grams(total)} g per diner: ${grams(unserved)} unserved, ${grams(plate)} plate waste`,
      )}
    >
      <circle cx="100" cy="100" r="99" className="rim" />
      <circle cx="100" cy="100" r="52" className="middle" />
      <g transform="rotate(-90 100 100)">
        {arcs.map(({ kind, share, start }) =>
          share > 0 ? (
            <circle
              key={kind}
              className={kind}
              cx="100"
              cy="100"
              r={RADIUS}
              strokeDasharray={`${Math.max(1, share * LENGTH - (both ? GAP : 0))} ${LENGTH}`}
              strokeDashoffset={-(start * LENGTH + (both ? GAP / 2 : 0))}
            />
          ) : null,
        )}
      </g>
      <text
        x="100"
        y="106"
        className="total"
        // Squeeze a mistyped huge weight so it stays on the plate.
        textLength={grams(total).length > 7 ? 92 : undefined}
        lengthAdjust="spacingAndGlyphs"
      >
        {grams(total)}
      </text>
      <text x="100" y="125" className="unit">
        {t("公克／人", "g per diner")}
      </text>
    </svg>
  );
}
