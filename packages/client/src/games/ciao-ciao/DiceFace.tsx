import type { DiceValue } from "@bodobako/shared";
import { X } from "lucide-react";
import { CC, FONT_HEADLINE } from "./constants";

interface DiceFaceProps {
  value: DiceValue | null | "?";
  size?: "sm" | "md" | "lg";
  animate?: boolean;
}

const sizeMap = {
  sm: "size-[40px] text-[24px]",
  md: "size-[64px] text-[40px]",
  lg: "size-[80px] text-[52px]",
};
const iconMap = { sm: 20, md: 32, lg: 42 };

export function DiceFace({ value, size = "md", animate }: DiceFaceProps) {
  const isX = value === "x";
  const display = value === null || value === "?" ? "?" : isX ? null : String(value);

  return (
    <div
      className={`ciao-die ${sizeMap[size]} inline-flex items-center justify-center rounded-xl bg-white shadow-inner
                  border-2 border-gray-200 ${animate ? "ciao-dice-reveal" : ""}`}
      style={{
        fontWeight: 900,
        lineHeight: 1,
        fontFamily: `var(--ciao-numerals, ${FONT_HEADLINE})`,
        color: `var(--ciao-die-ink, ${value === "?" || value === null ? CC.outline : CC.onSurface})`,
      }}
    >
      {isX ? (
        <X size={iconMap[size]} strokeWidth={3.5} color={CC.error} aria-label="×" />
      ) : (
        display
      )}
    </div>
  );
}
