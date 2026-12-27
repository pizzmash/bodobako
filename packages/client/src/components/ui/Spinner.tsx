import type { CSSProperties } from "react";

interface SpinnerProps {
  size?: number;
  /** Override border color (Tailwind class pairs, e.g. "border-white/40 border-t-white") */
  colorClass?: string;
}

/**
 * 共通ローディングスピナー。
 */
export function Spinner({
  size = 32,
  colorClass = "border-[var(--soft)] border-t-[var(--accent)]",
}: SpinnerProps) {
  const spinnerStyle = {
    "--spinner-size": `${size}px`,
    "--spinner-border": `${Math.max(2, size / 12)}px`,
  } as CSSProperties;

  return (
    <span
      style={spinnerStyle}
      className={`inline-block shrink-0 h-[var(--spinner-size)] w-[var(--spinner-size)] rounded-full border-[length:var(--spinner-border)] animate-spin ${colorClass}`}
      role="status"
      aria-label="読み込み中"
    />
  );
}
