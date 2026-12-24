import type { ReactNode } from "react";
import { foodKind, type FoodKind } from "./food-kind";

// Original artwork. Food keeps its natural colors and never carries a value.
const Plate = ({ children }: { children: ReactNode }) => (
  <>
    <ellipse cx="32" cy="46" rx="28" ry="10" fill="#bccbc3" />
    <ellipse cx="32" cy="43.5" rx="28" ry="10" fill="#fff" />
    <ellipse cx="32" cy="43.5" rx="21" ry="6.6" fill="#e4ece8" />
    {children}
  </>
);
const Bowl = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <path d="M9 33h46c0 12-7 19-15 21H24C16 52 9 45 9 33Z" fill="#2f7a60" />
    <path
      d="M9 33h46c0 2-.2 3.8-.6 5.5H9.6C9.2 36.8 9 35 9 33Z"
      fill="#256450"
    />
    <rect x="7" y="30.5" width="50" height="4.5" rx="2.25" fill="#4a9a7d" />
    <rect x="24" y="53" width="16" height="4" rx="2" fill="#256450" />
  </>
);
const Mound = () => (
  <>
    <path
      d="M11 32c-1-5 3-8 7-8 1-6 7-9 11-7 4-5 12-3 13 2 6-1 10 3 9 7 3 1 3 4 2 6Z"
      fill="#fffdf6"
      stroke="#e0d9c4"
      strokeWidth="1.5"
    />
    <path
      d="m19 28 3-1m5-5 3 1m6-2 3-1m-9 8 3 1m7-3 3-1"
      stroke="#d8cfb4"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </>
);
const Broth = ({ fill, light }: { fill: string; light: string }) => (
  <>
    <ellipse cx="32" cy="31" rx="24" ry="8" fill={fill} />
    <ellipse cx="32" cy="30" rx="20" ry="5.5" fill={light} />
  </>
);
const Steam = () => (
  <path
    d="M23 17c-3-3 3-5 0-9m9 8c-3-3 3-5 0-9m9 10c-3-3 3-5 0-9"
    fill="none"
    stroke="#b4c6bd"
    strokeWidth="2.2"
    strokeLinecap="round"
  />
);
const Scallion = ({ d }: { d: string }) => (
  <path d={d} stroke="#4f9d62" strokeWidth="2.4" strokeLinecap="round" />
);

const foods: Record<FoodKind, ReactNode> = {
  rice: (
    <Bowl>
      <Mound />
    </Bowl>
  ),
  sweet: (
    <Bowl>
      <Mound />
      <g fill="#ee9a3f">
        <rect
          x="19"
          y="21"
          width="8"
          height="7"
          rx="2"
          transform="rotate(-14 23 24)"
        />
        <rect
          x="31"
          y="16.5"
          width="8"
          height="7"
          rx="2"
          transform="rotate(12 35 20)"
        />
        <rect
          x="39"
          y="24"
          width="7"
          height="6"
          rx="2"
          transform="rotate(-8 42 27)"
        />
      </g>
    </Bowl>
  ),
  topped: (
    <Bowl>
      <Mound />
      <g fill="#b9713a">
        <rect
          x="17"
          y="21"
          width="17"
          height="6.5"
          rx="3"
          transform="rotate(-16 25 24)"
        />
        <rect
          x="27"
          y="17"
          width="18"
          height="6.5"
          rx="3"
          transform="rotate(10 36 20)"
        />
        <rect
          x="29"
          y="24"
          width="17"
          height="6"
          rx="3"
          transform="rotate(-6 37 27)"
        />
      </g>
      <Scallion d="m27 19 2-2m10 9 2-1" />
    </Bowl>
  ),
  noodles: (
    <Bowl>
      <path
        d="M41 27 57 6m-10 22L61 10"
        stroke="#9a6a44"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <Broth fill="#a86a34" light="#c58a48" />
      <path
        d="M13 30c4-7 9-7 12 0m-7 1c4-9 10-9 14 0m-8 1c4-9 10-9 14 0"
        fill="none"
        stroke="#f4d98f"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <rect x="37" y="22" width="12" height="7" rx="3" fill="#8a4c37" />
      <Scallion d="m31 27 2-1m2 5 2-1" />
    </Bowl>
  ),
  soup: (
    <Bowl>
      <Steam />
      <Broth fill="#d3a457" light="#efcb84" />
      <g fill="#fff6e0">
        <rect x="20" y="27" width="7" height="4.5" rx="1.5" />
        <rect x="35" y="28" width="7" height="4.5" rx="1.5" />
      </g>
      <Scallion d="m29 28 2-1m13-1 2 1m-30 4 2 1" />
    </Bowl>
  ),
  tomatoEgg: (
    <Plate>
      <g fill="#f6cf5a">
        <circle cx="19" cy="37" r="8" />
        <circle cx="31" cy="29" r="11" />
        <circle cx="45" cy="37" r="8" />
        <rect x="16" y="33" width="32" height="13" rx="6" />
      </g>
      <path
        d="M22 29c3-5 8-5 10-3m4 12c3-3 7-3 9 0"
        fill="none"
        stroke="#fbe59c"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M13 40c0-7 5-10 11-9 0 7-4 11-11 9Z" fill="#dc5a41" />
      <path d="M33 26c4-6 11-5 14 0-3 6-11 6-14 0Z" fill="#dc5a41" />
      <path d="M27 44c1-6 7-8 12-5-1 6-7 8-12 5Z" fill="#c94a34" />
      <Scallion d="m27 24 2-2m-4 14 2-1m21 0 2 2" />
    </Plate>
  ),
  egg: (
    <Plate>
      <path
        d="M11 38c0-8 7-7 11-12 5-6 13-5 17 0 3 4 12 3 14 10 2 9-9 11-21 11S11 46 11 38Z"
        fill="#fffdf6"
        stroke="#e3dcc8"
        strokeWidth="1.5"
      />
      <ellipse cx="33" cy="34" rx="10" ry="8" fill="#f4b942" />
      <path
        d="M27 33c1-3 3-4 6-4"
        fill="none"
        stroke="#fde6a8"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </Plate>
  ),
  tofu: (
    <Plate>
      {[
        [10, 27],
        [33, 27],
        [21.5, 17],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 5 11 0l10 5-10 5Z" fill="#c98a4d" />
          <path d="M0 5v9.5l11 5V10Z" fill="#fbf1d8" />
          <path d="M21 5v9.5l-10 5V10Z" fill="#ead7ab" />
        </g>
      ))}
      <Scallion d="m30 21 3 1m-14 9 3 1m21-1 3 1" />
    </Plate>
  ),
  chicken: (
    <Plate>
      <path
        d="m43 24 8-8"
        stroke="#f5ecd9"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="50" cy="12.5" r="4" fill="#f5ecd9" />
      <circle cx="54.5" cy="17" r="4" fill="#f5ecd9" />
      <path
        d="M12 36c-1-9 8-18 20-19 9-1 16 5 14 13-2 10-13 16-23 15-6-1-11-4-11-9Z"
        fill="#b8672f"
      />
      <path
        d="M19 33c1-6 7-10 13-11"
        fill="none"
        stroke="#e09a56"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="m25 38 1 0m8-6 1 0m-2 8 1 0m6-14 1 0"
        stroke="#fbe9b7"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </Plate>
  ),
  meat: (
    <Plate>
      {[-1, 0, 1].map((i) => (
        <g
          key={i}
          transform={`translate(${32 + i * 12} ${34 - (i ? 0 : 3)}) rotate(${12 + i * 5})`}
        >
          <rect x="-8" y="-13" width="17" height="25" rx="7" fill="#a4553f" />
          <path
            d="M-5-7c0-3 2-4 4-4M-4 2c3-2 6-2 9 0"
            fill="none"
            stroke="#eebfa7"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      ))}
      <Scallion d="m20 25 2-2m18 17 3 1m-14 1 3-1" />
    </Plate>
  ),
  fish: (
    <Plate>
      <path d="M44 33 57 23c1 7 1 13-1 19Z" fill="#4d879c" />
      <path
        d="M7 34c6-10 15-14 24-13 8 1 13 6 17 12-5 7-11 11-19 11-9 0-17-4-22-10Z"
        fill="#6ea6ba"
      />
      <path
        d="M10 36c8 3 24 4 36 0-4 5-10 8-17 8-8 0-14-3-19-8Z"
        fill="#cfe3e8"
      />
      <circle cx="17" cy="31" r="2" fill="#1f3f49" />
      <path
        d="M24 26c3 4 3 9 0 13m9-11c2 2 2 5 0 7m7-6c1 2 1 3 0 5"
        fill="none"
        stroke="#4d879c"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Plate>
  ),
  greens: (
    <Plate>
      <path d="M12 43C5 34 9 23 20 21c6 8 4 18-8 22Z" fill="#6fb574" />
      <path d="M52 43c7-9 3-20-8-22-6 8-4 18 8 22Z" fill="#6fb574" />
      <path
        d="M17 45c-3-14 4-26 15-31 11 5 18 17 15 31-9 4-21 4-30 0Z"
        fill="#a9d89a"
      />
      <path
        d="M23 47c-2-10 2-18 9-22 7 4 11 12 9 22-6 2-12 2-18 0Z"
        fill="#dcefc4"
      />
      <path
        d="M32 47V24m0 11-6-5m6 12-6-5m6-2 6-5m-6 12 6-5"
        fill="none"
        stroke="#8cc484"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Plate>
  ),
  root: (
    <>
      <ellipse cx="32" cy="55" rx="23" ry="3.5" fill="#d3ded8" />
      <path d="M31 20c-1-6 1-10 6-12l4 4c-4 1-5 4-5 8Z" fill="#5a8f55" />
      <ellipse cx="16" cy="37" rx="11" ry="16" fill="#d97f2e" />
      <ellipse cx="48" cy="37" rx="11" ry="16" fill="#d97f2e" />
      <ellipse cx="24" cy="37" rx="11" ry="18" fill="#ea9440" />
      <ellipse cx="40" cy="37" rx="11" ry="18" fill="#ea9440" />
      <ellipse cx="32" cy="37" rx="8.5" ry="18.5" fill="#f4ab5c" />
    </>
  ),
  fruit: (
    <>
      <ellipse cx="32" cy="56" rx="18" ry="3.5" fill="#d3ded8" />
      <path
        d="M32 19c6-5 21-4 21 13 0 13-8 24-15 24-3 0-4-1-6-1s-3 1-6 1c-7 0-15-11-15-24 0-17 15-18 21-13Z"
        fill="#9ccc5f"
      />
      <path
        d="M19 40c-3-7-2-13 3-16"
        fill="none"
        stroke="#cfe8a4"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M32 20c0-6 1-9 3-12"
        fill="none"
        stroke="#7a5236"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M36 14c3-6 9-8 15-6-2 6-8 9-15 6Z" fill="#4f9d62" />
    </>
  ),
  milk: (
    <>
      <ellipse cx="32" cy="57" rx="17" ry="3" fill="#d3ded8" />
      <path d="M18 24 25 11h14l7 13Z" fill="#dbe8f0" />
      <rect x="23" y="6" width="18" height="6" rx="2" fill="#4f8fb8" />
      <rect
        x="18"
        y="24"
        width="28"
        height="33"
        rx="3"
        fill="#fff"
        stroke="#d2dfe7"
        strokeWidth="1.5"
      />
      <path
        d="M18 38c5-4 9 3 14 0s9-3 14 0v16a3 3 0 0 1-3 3H21a3 3 0 0 1-3-3Z"
        fill="#78b0d2"
      />
    </>
  ),
  bread: (
    <>
      <ellipse cx="32" cy="55" rx="23" ry="3.5" fill="#d3ded8" />
      <path
        d="M11 27c0-9 9-14 21-14s21 5 21 14c0 4-2 6-4 7v16c0 3-2 5-5 5H20c-3 0-5-2-5-5V34c-2-1-4-3-4-7Z"
        fill="#c98444"
      />
      <path
        d="M16 27c0-6 7-9 16-9s16 3 16 9c0 3-1 4-4 5v14c0 3-1 4-4 4H24c-3 0-4-1-4-4V32c-3-1-4-2-4-5Z"
        fill="#f7dfae"
      />
      <path
        d="m27 28 2 0m7 4 2 0m-10 8 2 0m8 3 1 0"
        stroke="#deb877"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </>
  ),
  tray: (
    <>
      <rect x="5" y="15" width="54" height="38" rx="8" fill="#b9c9c1" />
      <rect x="5" y="12" width="54" height="38" rx="8" fill="#fff" />
      <g fill="#e4ece8">
        <rect x="9" y="16" width="22" height="13" rx="4" />
        <rect x="34" y="16" width="21" height="13" rx="4" />
        <rect x="9" y="32" width="46" height="14" rx="4" />
      </g>
      <path d="M12 28c0-7 3-9 8-9s8 2 8 9Z" fill="#a9d89a" />
      <path d="M37 28c0-6 3-8 8-8s8 2 8 8Z" fill="#b8672f" />
      <path
        d="M13 45c0-8 5-10 12-10s9 3 9 10Z"
        fill="#fffdf6"
        stroke="#e0d9c4"
        strokeWidth="1.5"
      />
      <circle cx="44" cy="40" r="5" fill="#f6cf5a" />
    </>
  ),
  dish: (
    <Plate>
      <path
        d="M12 41c0-13 9-21 20-21s20 8 20 21c-11 4-29 4-40 0Z"
        fill="#8fb3a4"
      />
      <path
        d="M19 36c1-6 5-10 10-11"
        fill="none"
        stroke="#cfe0d8"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="17" r="4" fill="#5f8c7a" />
    </Plate>
  ),
};

/** A picture for a dish name. The name itself must be written nearby. */
export function Food({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  return (
    <span className={"food " + className} aria-hidden="true">
      <svg viewBox="0 0 64 64">{foods[foodKind(name)]}</svg>
    </span>
  );
}

const face = "#0f6047";
const Face = ({ children }: { children: ReactNode }) => (
  <>
    <circle cx="32" cy="33.5" r="28" fill="#bccbc3" />
    <circle cx="32" cy="31" r="28" fill="#fff" />
    <circle cx="32" cy="31" r="21" fill="#e4ece8" />
    <g
      fill="none"
      stroke={face}
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </g>
  </>
);
const Eyes = ({ y = 27 }: { y?: number }) => (
  <g fill={face} stroke="none">
    <circle cx="24.5" cy={y} r="3" />
    <circle cx="39.5" cy={y} r="3" />
  </g>
);
const moods = {
  finished: (
    <Face>
      <Eyes />
      <path d="M22 35c3 9 17 9 20 0" />
    </Face>
  ),
  portion: (
    <Face>
      <g stroke="none">
        <path
          d="M12 36c0-8 5-10 8-10 1-8 8-11 13-9 5-3 11 1 11 7 5 0 8 5 8 12-6 12-34 12-40 0Z"
          fill="#fffdf6"
          stroke="#d8cfb4"
          strokeWidth="1.8"
        />
        <path
          d="m24 25 2-1m8-2 2 1m5 6 2 1"
          stroke="#d8cfb4"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
      <Eyes y={33} />
      <path d="M28 40.5c2-2.5 6-2.5 8 0" />
    </Face>
  ),
  taste: (
    <Face>
      <path d="m21 24 6 3-6 3m22-6-6 3 6 3" />
      <path d="M23 38c3-3 5 2 9 0s6-3 9 0" />
    </Face>
  ),
  time: (
    <Face>
      <path d="M32 18v13l8 6" />
      <path d="M32 12.5v.1M50.5 31h.1M32 49.5v.1M13.5 31h.1" />
    </Face>
  ),
  appetite: (
    <Face>
      <path d="M21 27h7m8 0h7M26 38h12" />
    </Face>
  ),
  other: (
    <>
      <path
        d="M14 12h36a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8H32L20 57V46h-6a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8Z"
        fill="#bccbc3"
      />
      <path
        d="M14 9h36a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8H32L20 54V43h-6a8 8 0 0 1-8-8V17a8 8 0 0 1 8-8Z"
        fill="#fff"
      />
      <g fill={face}>
        <circle cx="20" cy="26" r="3.4" />
        <circle cx="32" cy="26" r="3.4" />
        <circle cx="44" cy="26" r="3.4" />
      </g>
    </>
  ),
};
export type MoodName = keyof typeof moods;

/** The app's plate with an expression. */
export const Mood = ({
  name,
  className = "",
}: {
  name: MoodName;
  className?: string;
}) => (
  <svg viewBox="0 0 64 64" className={"mood " + className} aria-hidden="true">
    {moods[name]}
  </svg>
);

const Pot = ({ x = 0, y = 0 }: { x?: number; y?: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-3" y="12" width="46" height="5" rx="2.5" fill="#7f9a8e" />
    <path d="M2 14h36v17a7 7 0 0 1-7 7H9a7 7 0 0 1-7-7Z" fill="#a9beb4" />
    <path d="M7 19v11" stroke="#d6e2dc" strokeWidth="3" strokeLinecap="round" />
  </g>
);
const Heap = ({ x, y, fill }: { x: number; y: number; fill: string }) => (
  <path
    transform={`translate(${x} ${y})`}
    d="M0 12C0 5 4 5 7 4c2-5 9-5 11-1 5-1 9 2 10 9Z"
    fill={fill}
  />
);
const egg = "#e8a317",
  tomato = "#c8402b";
const scenes = {
  // A pot and a plate, each with its own leftovers.
  weigh: (
    <>
      <rect x="6" y="62" width="84" height="6" rx="3" fill="#6d8a7d" />
      <Heap x={11} y={14} fill={egg} />
      <Pot x={5} y={12} />
      <rect x="4" y="50" width="42" height="12" rx="4" fill="#fff" />
      <rect x="17" y="53" width="16" height="6" rx="2" fill={egg} />
      <Heap x={57} y={28} fill={tomato} />
      <path d="M52 39h38c-2 7-9 11-14 11H66c-5 0-12-4-14-11Z" fill="#dfe9e4" />
      <rect x="50" y="50" width="42" height="12" rx="4" fill="#fff" />
      <rect x="63" y="53" width="16" height="6" rx="2" fill={tomato} />
    </>
  ),
  see: (
    <>
      <rect x="10" y="10" width="66" height="54" rx="8" fill="#fff" />
      {[
        [18, 14, 13],
        [32, 20, 14],
        [46, 9, 12],
      ].map(([x, a, b]) => (
        <g key={x}>
          <rect
            x={x}
            y={56 - b - a - 2}
            width="10"
            height={a}
            rx="2"
            fill={egg}
          />
          <rect x={x} y={56 - b} width="10" height={b} rx="2" fill={tomato} />
        </g>
      ))}
      <path
        d="m74 54 12 12"
        stroke="#7f9a8e"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <circle
        cx="65"
        cy="44"
        r="14"
        fill="#dff0e4"
        fillOpacity=".92"
        stroke="#7f9a8e"
        strokeWidth="4"
      />
      <path
        d="m59 44 4 4 8-8"
        fill="none"
        stroke="#0f6047"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  plan: (
    <>
      <rect x="10" y="12" width="48" height="50" rx="7" fill="#fff" />
      <path d="M10 26v-7a7 7 0 0 1 7-7h34a7 7 0 0 1 7 7v7Z" fill="#6fb98f" />
      <path
        d="M22 8v8m24-8v8"
        stroke="#dff0e4"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <g fill="#dbe4de">
        <rect x="17" y="32" width="9" height="8" rx="2" />
        <rect x="30" y="32" width="9" height="8" rx="2" />
        <rect x="17" y="45" width="9" height="8" rx="2" />
      </g>
      <Heap x={50} y={29} fill="#fffdf6" />
      <Pot x={44} y={27} />
    </>
  ),
  share: (
    <>
      <path d="m66 20-22 18h4v26h36V38h4Z" fill="#fff" />
      <path d="M66 14 40 36l4 4 22-18 22 18 4-4Z" fill="#6fb98f" />
      <rect x="60" y="46" width="12" height="18" rx="2" fill="#a9beb4" />
      <path d="M6 42h34v18a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5Z" fill="#e2b77c" />
      <rect x="3" y="36" width="40" height="9" rx="3" fill="#cf9d5b" />
      <path
        d="M23 60c-6-4-8-6-8-9 0-4 6-5 8-1 2-4 8-3 8 1 0 3-2 5-8 9Z"
        fill="#fff"
      />
    </>
  ),
  event: (
    <>
      <path
        d="M70 66V10"
        stroke="#7f9a8e"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M70 12h20l-5 8 5 8H70Z" fill="#6fb98f" />
      {[14, 34, 54].map((x, i) => (
        <g key={x} opacity={i === 2 ? 0.35 : 1}>
          <circle cx={x} cy="34" r="8" fill="#0f6047" />
          <path
            d={`M${x - 11} 66c0-13 4-20 11-20s11 7 11 20Z`}
            fill="#0f6047"
          />
        </g>
      ))}
    </>
  ),
  portion: (
    <>
      <Heap x={8} y={14} fill="#fffdf6" />
      <Heap x={24} y={14} fill="#fffdf6" />
      <path d="M4 26h52c0 18-10 30-18 34H22C14 56 4 44 4 26Z" fill="#2f7a60" />
      <rect x="2" y="24" width="56" height="6" rx="3" fill="#4a9a7d" />
      <path d="M66 40h26c0 11-5 17-9 20h-8c-4-3-9-9-9-20Z" fill="#6fb98f" />
      <path d="M69 39c0-6 4-8 10-8s10 2 10 8Z" fill="#fffdf6" />
      <rect x="64" y="38" width="30" height="5" rx="2.5" fill="#a9d8bc" />
    </>
  ),
  time: (
    <>
      <circle cx="48" cy="38" r="29" fill="#a9beb4" />
      <circle cx="48" cy="36" r="29" fill="#fff" />
      <path d="M48 36V14a22 22 0 0 1 20 13Z" fill="#6fb98f" />
      <path
        d="M48 19v17l12-6"
        fill="none"
        stroke="#0f6047"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  supply: (
    <>
      <path
        d="M36 20c-4-4 4-6 0-12m12 12c-4-4 4-6 0-12m12 12c-4-4 4-6 0-12"
        fill="none"
        stroke="#a9beb4"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g transform="translate(16 12) scale(1.6)">
        <Pot x={0} y={-3} />
      </g>
    </>
  ),
};
export type SceneName = keyof typeof scenes;

export const Scene = ({
  name,
  className = "",
}: {
  name: SceneName;
  className?: string;
}) => (
  <svg viewBox="0 0 96 72" className={"scene " + className} aria-hidden="true">
    {scenes[name]}
  </svg>
);

// Ten bowls stand for all the food cooked.
const bowl =
  "M3 9.5C3.5 5 8 2.5 12 2.5s8.5 2.5 9 7ZM1.5 10.5h21c0 5-2.5 8-5.5 9.5v2H7v-2c-3-1.5-5.5-4.5-5.5-9.5Z";
/** Shares of everything cooked, as ten bowls filled from the right. */
export function TenBowls({
  unserved,
  plate,
}: {
  unserved: number;
  plate: number;
}) {
  // Positions along the row, in bowls.
  const eaten = Math.max(0, 10 - unserved - plate);
  const parts = [
    ["eaten", 0, eaten],
    ["unserved", eaten, eaten + unserved],
    ["plate", eaten + unserved, 10],
  ] as const;
  return (
    <svg viewBox="0 0 240 24" className="tenBowls" aria-hidden="true">
      <defs>
        <clipPath id="ten-bowls">
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} d={bowl} transform={`translate(${i * 24} 0)`} />
          ))}
        </clipPath>
      </defs>
      <g clipPath="url(#ten-bowls)">
        {parts.map(([kind, from, to]) => (
          <rect
            key={kind}
            className={kind}
            // Each bowl is 21 wide in a 24 wide slot, so skip the empty gaps.
            x={at(from)}
            width={Math.max(0, at(to) - at(from))}
            height="24"
          />
        ))}
      </g>
    </svg>
  );
}
const at = (bowls: number) => {
  const whole = Math.min(9, Math.floor(bowls));
  return whole * 24 + 1.5 + (bowls - whole) * 21;
};
