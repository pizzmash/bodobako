import { quacks as q } from "@bodobako/shared";
import { memo } from "react";
import { Chip, IngredientDefs } from "./Ingredients";

export const seatColors = [
  ["#bc3731", "#711c20", "#fff8e8", "#ab4c32", "#58231f", "#f8b283"],
  ["#245dae", "#173564", "#fff8e8", "#3984ab", "#143d5d", "#b4e7f6"],
  ["#e9be39", "#886118", "#332115", "#bc8834", "#674320", "#ffe39a"],
  ["#227a52", "#154732", "#fff8e8", "#48805a", "#1b443d", "#bde2ab"],
];
const shapes = ["M5 0L10 9H0Z", "M0 5L5 0L10 5L5 10Z", "M5 0L10 4L8 10H2L0 4Z", "M0 0H10V10H0Z"];
export function SeatMark({ seat }: { seat: number }) {
  return (
    <svg width="14" height="14" viewBox="-1 -1 12 12" aria-hidden>
      <path d={shapes[seat]} fill={seatColors[seat][0]} stroke="currentColor" strokeWidth=".85" />
    </svg>
  );
}

export const Defs = memo(function Defs() {
  return (
    <svg width="0" height="0" aria-hidden className="absolute">
      <defs>
        <IngredientDefs />
        <linearGradient id="qs-page" x2="60%" y2="100%">
          <stop stopColor="#d2a260" />
          <stop offset=".35" stopColor="#fff1cb" />
          <stop offset=".73" stopColor="#fff1cb" />
          <stop offset="1" stopColor="#c88e4a" />
        </linearGradient>
        <linearGradient id="qs-brass" x2="0" y2="1">
          <stop stopColor="#623719" />
          <stop offset=".26" stopColor="#ffe5a1" />
          <stop offset=".63" stopColor="#b77a36" />
          <stop offset="1" stopColor="#623719" />
        </linearGradient>
        <linearGradient id="qs-plank" x2="0" y2="1">
          <stop stopColor="#946044" />
          <stop offset=".06" stopColor="#67412c" />
          <stop offset="1" stopColor="#382016" />
        </linearGradient>
        <linearGradient id="qs-glass">
          <stop stopColor="#68afb7" />
          <stop offset=".31" stopColor="#e3fcf4" />
          <stop offset="1" stopColor="#74a6b3" />
        </linearGradient>
        <linearGradient id="qs-liquid" x2="0" y2="1">
          <stop stopColor="#65cfac" />
          <stop offset=".36" stopColor="#158980" />
          <stop offset="1" stopColor="#08524f" />
        </linearGradient>
        <radialGradient id="qs-silver" cx=".26" cy=".22" r=".8">
          <stop stopColor="#fffef5" />
          <stop offset=".48" stopColor="#d5c7ac" />
          <stop offset="1" stopColor="#565262" />
        </radialGradient>
        <linearGradient id="qs-bubble" x2=".25" y2="1">
          <stop stopColor="#abdeab" />
          <stop offset="1" stopColor="#38805a" />
        </linearGradient>
        <g id="qs-foam" stroke="#1f563c" strokeWidth="3" fill="url(#qs-bubble)">
          <ellipse cx="-44" cy="-4" rx="10" ry="10" />
          <ellipse cx="42" cy="-5" rx="11.5" ry="11" />
          <ellipse cx="-6" cy="33" rx="23" ry="14" />
          <ellipse cy="-3" rx="46" ry="40" />
          <path d="M-38 -18Q-32 -31 -19 -35" fill="none" stroke="#eeffe2" strokeWidth="5" strokeLinecap="round" />
          <g fill="#bff5c7" stroke="none">
            <circle cx="36" cy="13" r="4" />
            <circle cx="42" cy="24" r="3" />
            <circle cx="-43" cy="26" r="2.8" />
          </g>
        </g>
        <g id="qs-gem">
          <path d="M28 5L77 12L96 53L68 93L20 83L4 38Z" fill="#b01932" stroke="#791829" strokeWidth="4" />
          <path d="M28 5L77 12L56 31L25 47L4 38Z" fill="#ff6974" />
          <path d="M20 83L52 66L71 57L96 53L68 93Z" fill="#92132d" />
          <path d="M25 47L42 25L72 32L71 57L51 72Z" fill="#e22d43" />
          <path d="M8 36L28 9L35 27Z" fill="#fff4ee" />
          <path d="M42 25L72 32L77 12" fill="none" stroke="#ff8d86" strokeWidth="2" />
        </g>
        <g id="qs-rat" fill="currentColor">
          <path
            d="M47 60C6 67 9 36 31 37Q37 37 34 29"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M27 60Q25 39 49 40Q63 30 70 44L83 52L70 53Q71 61 60 61L65 67H56L51 61H43L46 68H37L34 61Z" />
          <circle cx="56" cy="39" r="8" />
          <circle cx="64" cy="40" r="6" />
          <circle cx="68" cy="47" r="1.9" fill="#522c1a" />
        </g>
        <g id="qs-drop" fill="none" stroke="currentColor" strokeLinecap="round">
          <path d="M50 23C45 34 29 43 29 55A21 21 0 0 0 71 55C71 43 55 34 50 23Z" strokeWidth="6" />
          <path d="M44 44Q36 51 39 58" strokeWidth="4" />
        </g>
        <g id="qs-flame">
          <path
            d="M27 72Q-4 69 8 26Q11 39 16 40Q13 18 39 2Q36 23 47 34Q65 66 27 72"
            fill="#ec701c"
            stroke="#532e20"
            strokeWidth="3"
          />
          <path d="M27 70Q5 63 12 38Q16 47 19 48Q19 29 34 14Q30 32 43 49Q49 65 27 70" fill="#ffd14b" />
          <path d="M27 68Q13 58 30 37Q28 49 37 57Q38 66 27 68" fill="#fff6bd" />
        </g>
        {seatColors.map(([face, edge, , metal, shade, shine], i) => (
          <g key={i}>
            <linearGradient id={`qs-wood-${i}`} x2=".35" y2="1">
              <stop stopColor={face} />
              <stop offset=".4" stopColor={face} />
              <stop offset="1" stopColor={edge} />
            </linearGradient>
            <linearGradient id={`qs-rim-${i}`} x2=".83" y2=".75">
              <stop stopColor={shine} />
              <stop offset=".38" stopColor={metal} />
              <stop offset="1" stopColor={shade} />
            </linearGradient>
            <linearGradient id={`qs-body-${i}`}>
              <stop stopColor={shade} />
              <stop offset=".28" stopColor={metal} />
              <stop offset=".53" stopColor={shade} />
              <stop offset=".81" stopColor={metal} />
              <stop offset="1" stopColor={shade} />
            </linearGradient>
          </g>
        ))}
      </defs>
    </svg>
  );
});

type PieceProps = { x?: number; y?: number; size?: number };
export function Coin({
  seat,
  kind = "seat",
  size = 52,
  x = 0,
  y = 0,
}: PieceProps & {
  seat: number;
  kind?: "seat" | "drop" | "tube" | "rat";
}) {
  const [, side, paint] = seatColors[seat];
  return (
    <svg viewBox="0 0 100 100" x={x} y={y} width={size} height={size} color={paint} aria-hidden>
      <circle cx="50" cy="54" r="44" fill={side} stroke="#391c11" strokeWidth="2" />
      <circle cx="50" cy="45" r="44" fill={`url(#qs-wood-${seat})`} stroke={side} strokeWidth="2" />
      <path d="M8 32Q16 1 50 3L71 8" stroke="#fff2d6" strokeWidth="2" fill="none" />
      <path
        d="M14 26Q30 19 85 26M7 42Q56 50 92 40M15 65Q61 60 82 68"
        opacity=".1"
        stroke="white"
        strokeWidth="2"
        fill="none"
      />
      <path d={shapes[seat]} transform="translate(45 7)" fill={paint} />
      {kind === "seat" ? (
        <text x="50" y="66" textAnchor="middle" fontSize="55" fontWeight="900" fill={paint}>
          {q.seatLetter(seat)}
        </text>
      ) : (
        <use href={kind === "rat" ? "#qs-rat" : "#qs-drop"} />
      )}
      {kind === "tube" && <path d="M45 84v6M55 84v6" stroke={paint} strokeWidth="3" />}
    </svg>
  );
}

export function Ruby({ size = 20, x = 0, y = 0 }: PieceProps) {
  return (
    <svg viewBox="0 0 100 100" x={x} y={y} width={size} height={size} aria-hidden>
      <use href="#qs-gem" />
    </svg>
  );
}

export function Bag({ size = 36, x = 0, y = 0, empty = false }: PieceProps & { empty?: boolean }) {
  return (
    <svg viewBox="0 0 120 134" x={x} y={y} width={size} height={(size * 134) / 120} aria-hidden>
      <path
        d="M26 14L93 14L90 35Q114 59 114 108Q113 126 97 126H23Q5 125 6 110Q6 58 30 35Z"
        fill="#192c45"
        stroke="#201a21"
        strokeWidth="4"
      />
      <ellipse cx="60" cy="14" rx="34" ry={empty ? 1 : 7} fill="#131c2a" stroke="#506684" strokeWidth="3" />
      <path
        d="M32 41Q14 63 23 110M55 38Q44 72 56 102M74 40Q94 63 94 115"
        stroke="#526987"
        fill="none"
        strokeWidth="3"
      />
      <path d="M28 34Q3 12 5 33Q5 47 29 33Q60 41 93 32M30 33L8 60" stroke="#f8efd3" fill="none" strokeWidth="5" />
    </svg>
  );
}

export function Bottle({ size = 32, x = 0, y = 0, full }: PieceProps & { full: boolean }) {
  return (
    <svg viewBox="0 0 160 220" x={x} y={y} width={size} height={(size * 220) / 160} aria-hidden>
      <path
        d="M60 25H100V70C100 87 152 84 152 148C152 233 8 233 8 148C8 84 60 87 60 70Z"
        fill="url(#qs-glass)"
        stroke="#285065"
        strokeWidth="5"
      />
      <ellipse cx="80" cy="20" rx="31" ry="13" fill="#bfe6e7" stroke="#285065" strokeWidth="5" />
      <ellipse cx="80" cy="19" rx="23" ry="7" fill="#134354" stroke="#fff" strokeWidth="2" />
      <path d="M67 37V70M50 92Q26 107 22 130" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
      <g className="qs-liquid" opacity={full ? 1 : 0}>
        <path d="M34 104H126C159 144 147 202 80 202C13 202 1 144 34 104" fill="url(#qs-liquid)" />
        <ellipse cx="80" cy="104" rx="47" ry="9" fill="#93edcf" stroke="#085352" strokeWidth="2" />
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={103 + 11 * i} cy={191 - 4 * i} r={4 - i} stroke="#bdf9e6" strokeWidth="2" fill="none" />
        ))}
      </g>
      {!full && <path d="M34 183Q81 220 126 183" stroke="#4aa6a4" strokeWidth="5" fill="none" />}
      <rect x="25" y="127" width="110" height="53" rx="7" fill="url(#qs-page)" stroke="#87532d" strokeWidth="3" />
      {full ? (
        <>
          <Chip chip="白1" x={25} y={133} size={40} />
          <path d="M65 152h24l-8 -8m8 8l-8 8" stroke="#241b18" strokeWidth="3" fill="none" />
          <Bag x={92} y={132} size={37} />
        </>
      ) : (
        <>
          <text x="80" y="167" textAnchor="middle" fontSize="36" fontWeight="800" fill="#2b1915">
            空
          </text>
          <path d="M30 175L130 132" stroke="#943d27" strokeWidth="3" />
        </>
      )}
    </svg>
  );
}
