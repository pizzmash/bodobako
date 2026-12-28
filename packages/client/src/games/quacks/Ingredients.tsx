import { quacks as q } from "@bodobako/shared";
import { memo } from "react";

export const inks: Record<q.Color, string[]> = {
  白: ["#ffffff", "#d2e5eb", "#647f93"],
  橙: ["#ffd279", "#e97c1d", "#8d3d13"],
  緑: ["#b7eb80", "#46a447", "#18552d"],
  青: ["#7de6f8", "#1678b2", "#10396c"],
  赤: ["#ff9680", "#cf3332", "#7a1724"],
  黄: ["#fff48d", "#e9b523", "#855107"],
  紫: ["#efa6f3", "#a94fb2", "#542463"],
  黒: ["#8295a4", "#384354", "#141725"],
};

function outline() {
  const pts = Array.from({ length: 20 }, (_, i) => {
    const angle = (i * Math.PI) / 10;
    const r = i % 2 ? 42 : 47;
    return [50 + Math.sin(angle) * r, 48 - Math.cos(angle) * r];
  });
  const mid = (i: number) => pts[i].map((x, j) => (x + pts[(i + 1) % 20][j]) / 2).join(" ");
  return "M" + mid(19) + pts.map(([x, y], i) => ` Q${x} ${y} ${mid(i)}`).join("") + "Z";
}
const edge = outline();

function Illustration({ color }: { color: q.Color }) {
  switch (color) {
    case "白":
      return (
        <>
          <path
            d="M24 72L42 17M25 70Q11 58 14 48Q24 54 25 70Q36 57 48 64Q38 73 25 70"
            fill="#528330"
            stroke="#264120"
            strokeWidth="3"
          />
          {[
            [34, 26],
            [47, 31],
            [26, 40],
            [41, 45],
            [29, 55],
            [43, 61],
          ].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y} r="7.7" fill="#fff2ae" stroke="#724720" />
              <circle cx={x + 1} cy={y + 1} r="3.5" fill="#efa624" stroke="none" />
              <circle cx={x - 2} cy={y - 2} r="2.3" fill="white" stroke="none" />
            </g>
          ))}
        </>
      );
    case "橙":
      return (
        <>
          <path
            d="M36 35Q45 12 58 24Q65 32 56 32Q49 32 54 27M35 35Q32 24 25 18Q35 15 41 33"
            fill="#457327"
            stroke="#21412c"
          />
          {[0, 1, 2, 3, 4].map((i) => (
            <ellipse
              key={i}
              cx={[24, 52, 31, 45, 38][i]}
              cy="52"
              rx="10"
              ry={i < 2 ? 18 : 22}
              fill={["#ba4b13", "#bf4b12", "#ed7910", "#f58118", "#ffb02e"][i]}
              stroke="#88320c"
              strokeWidth="1.6"
            />
          ))}
          <path d="M23 40Q19 45 19 49M38 34Q33 38 33 50" fill="none" stroke="#fff5bf" strokeWidth="2.6" />
        </>
      );
    case "緑":
      return (
        <g stroke="#112c22">
          <path
            d="M33 40L21 33L17 18M32 44L16 39L12 26M32 49L18 53L14 65M32 53L25 63L28 76M49 39L58 33L60 17M50 43L64 35L68 24M49 48L61 53L65 63M45 53L54 64L49 73"
            strokeWidth="3.5"
            fill="none"
          />
          <ellipse cx="40" cy="37" rx="13" ry="16" fill="#173c24" />
          <circle cx="35" cy="56" r="8" fill="#172b1e" />
          <path d="M40 26V46M33 34H47" fill="none" stroke="#fffadc" strokeWidth="4" />
          <path d="M31 56l2 -1M38 54l1 1M30 30l4 -5" stroke="#c4e85c" strokeWidth="2" />
        </g>
      );
    case "青":
      return (
        <>
          <path d="M27 36Q16 49 19 75Q30 55 44 46" fill="#14294a" strokeWidth="2.5" />
          <path d="M25 42C18 14 54 9 58 29Q62 44 49 47L46 51L42 49L38 51L30 44L28 40Z" fill="#b9e4ef" />
          <circle cx="38" cy="35" r="7.3" fill="#171c26" />
          <path d="M34 24Q43 18 52 27" stroke="#fff" strokeWidth="3.5" fill="none" />
          <path d="M47 44l2 -2" strokeWidth="2.5" />
          <path d="M26 47Q22 54 22 63" stroke="#79bdd6" fill="none" />
        </>
      );
    case "赤":
      return (
        <>
          <path d="M35 59Q39 71 53 74Q62 69 52 63L46 51" fill="#ffdfa0" />
          <ellipse cx="36" cy="42" rx="21" ry="24" transform="rotate(12 36 42)" fill="#b61a22" />
          {[
            [32, 26, 2.5],
            [42, 27, 3.3],
            [22, 42, 2.6],
            [33, 39, 4.1],
            [47, 40, 2.7],
            [28, 55, 3],
            [43, 52, 4],
          ].map(([x, y, r]) => (
            <circle key={x} cx={x} cy={y} r={r} stroke="none" fill="#fff6dc" />
          ))}
          <path d="M20 34Q23 27 26 26" stroke="#ff8f6c" fill="none" />
        </>
      );
    case "黄":
      return (
        <>
          <path d="M40 29Q24 29 21 15Q30 14 38 24Q32 13 37 11L42 22Q45 13 56 15Q54 27 40 29" fill="#5c8c2b" />
          <path
            d="M30 41C23 19 58 15 49 39L44 45Q55 46 59 34L64 36Q62 50 48 52L48 58L57 73L52 76L39 60Q30 62 26 76L21 74Q22 62 30 53V48Q19 55 16 63L12 60Q16 44 30 41"
            fill="#cc8125"
          />
          <path d="M29 31l5 -2M31 35l5 2M41 35l4 -3M33 42l6 -1M33 48l4 2M43 53l4 -2" fill="none" stroke="#5e3015" />
        </>
      );
    case "紫":
      return (
        <>
          <path
            d="M20 36C15 7 53 8 50 34Q60 33 57 42Q65 45 58 53Q62 62 54 62Q45 80 21 71Q12 68 22 60Q35 67 36 59Q37 54 29 54Q20 53 21 45Q7 44 14 36Z"
            fill="#f7c3ff"
            stroke="#51275a"
          />
          {[29, 40].map((x) => (
            <ellipse key={x} cx={x} cy="30" rx="2.4" ry="5.5" fill="#4a1857" stroke="none" />
          ))}
          <path d="M22 69Q38 75 45 65M24 25Q26 18 36 18" stroke="#fff" strokeWidth="3" fill="none" />
          <path d="M47 43q5 5 -1 9q6 1 4 6" stroke="#a745ad" fill="none" />
        </>
      );
    case "黒":
      return (
        <>
          <path d="M38 44Q33 21 22 22M40 44Q45 21 56 22" fill="none" />
          {[1, -1].map((k) => (
            <g key={k} transform={k === 1 ? "" : "translate(78 0) scale(-1 1)"}>
              <path d="M39 43Q4 12 14 43Q15 52 25 52C6 72 29 73 39 54" fill="#6e8090" />
              <path d="M35 45L16 34M39 49L18 44M32 54L22 63" stroke="#c2dce7" fill="none" strokeWidth="1.6" />
            </g>
          ))}
          <ellipse cx="39" cy="51" rx="4" ry="15" fill="#24202a" />
          <path d="M33 45C24 28 54 28 45 45L44 51H34Z" fill="#ffefd3" />
          <path d="M35 40h1m6 0h1" strokeWidth="3.5" />
          <path d="M39 45v1m-3 4v-2m6 2v-2" />
        </>
      );
  }
}

export function IngredientDefs() {
  return (
    <>
      {(Object.keys(inks) as q.Color[]).map((c) => {
        const [light, mid, dark] = inks[c];
        return (
          <g key={c}>
            <radialGradient id={`qs-ink-${c}`} cx=".3" cy=".22" r=".82">
              <stop stopColor={light} />
              <stop offset=".46" stopColor={mid} />
              <stop offset="1" stopColor={dark} />
            </radialGradient>
            <g
              id={`qs-illustration-${c}`}
              stroke="#33221e"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <Illustration color={c} />
            </g>
            <g id={`qs-face-${c}`} stroke="#34221d" strokeWidth="2">
              <path d={edge} transform="translate(0 5)" fill={dark} />
              <path d={edge} fill={`url(#qs-ink-${c})`} />
              <path
                d="M15 32Q20 18 29 18M32 17L42 13"
                stroke="#fff8dc"
                strokeWidth="2.4"
                fill="none"
                strokeLinecap="round"
              />
            </g>
          </g>
        );
      })}
    </>
  );
}

export const Chip = memo(function Chip({
  chip,
  size = 52,
  x = 0,
  y = 0,
  compact = false,
}: {
  chip: q.Chip;
  size?: number;
  x?: number;
  y?: number;
  compact?: boolean;
}) {
  const c = q.color(chip);
  const dark = c === "白" || c === "黄";
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} x={x} y={y} aria-hidden="true">
      <use href={`#qs-face-${c}`} />
      <use href={`#qs-illustration-${c}`} transform={compact ? "translate(13 9) scale(.45)" : undefined} />
      <text
        x={compact ? 56 : 78}
        y={compact ? 73 : 74}
        transform="skewX(-8)"
        fontSize={compact ? 65 : 56}
        fill={dark ? "#241b18" : "#fffae8"}
        fontWeight="900"
        paintOrder="stroke"
        textAnchor="middle"
        strokeLinejoin="round"
        stroke={dark ? "#fffae8" : "#201816"}
        strokeWidth={dark ? 6 : 7}
      >
        {q.value(chip)}
      </text>
    </svg>
  );
});
