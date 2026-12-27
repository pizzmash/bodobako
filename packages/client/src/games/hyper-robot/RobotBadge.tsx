import type { RobotColor } from "@bodobako/shared";
import { ROBOT_COLORS } from "./constants";

// 盤面と選択ボタンで同じ駒を使う。輪郭・アンテナ・目の形でも各機を区別できる。
const ANTENNA = {
  red: <path d="M6 13V4l7 7h6l7-7v9Z" />,
  yellow: <><path d="M16 5v7" stroke="currentColor" strokeWidth="3" /><circle cx="16" cy="5" r="3.3" /></>,
  green: <path d="M16 12C8 12 6 8 6 3c6 0 9 2 10 7 2-6 5-7 10-7 0 5-3 9-10 9Z" />,
  blue: <path d="m9 12 5-9h9l-3 5h5l-6 5Z" />,
  silver: <><rect x="10" y="4" width="12" height="8" rx="2" /><path d="M1 14h30v9H1Z" /></>,
};

const EYES = {
  red: <path d="m9 15 5 1v4H9Zm14 0-5 1v4h5Z" />,
  yellow: <circle cx="16" cy="17.5" r="3.5" />,
  green: <path d="M9 19q2-6 4 0m6 0q2-6 4 0" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" />,
  blue: <path d="M9 16h14v3.5H9Z" />,
  silver: <path d="M9 15h3v5H9Zm5.5 0h3v5h-3Zm5.5 0h3v5h-3Z" />,
};

export function RobotBadge({ color, size = 24 }: { color: RobotColor; size?: number | string }) {
  const radius = color === "yellow" ? 10 : color === "silver" ? 3 : 7;
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32" fill="currentColor"
      color={ROBOT_COLORS[color]} className="shrink-0 overflow-visible">
      <ellipse cx="16" cy="28" rx="13" ry="3" fill="#020816" opacity=".6" />
      <path d="M7 23h7v6H7zm11 0h7v6h-7z" opacity=".85" />
      {ANTENNA[color]}
      <rect x="3" y="8" width="26" height="18" rx={radius} />
      <path d="M8 10h15" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity=".48" />
      <rect x="6" y="12" width="20" height="11" rx={radius / 1.6} fill="#101c31" />
      {EYES[color]}
    </svg>
  );
}
