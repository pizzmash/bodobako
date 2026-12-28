import type { BgCssPattern, BgPattern } from "@bodobako/shared";
import { BG_SVG_PATTERN_META, isSvgBgPattern } from "@bodobako/shared";
import type { CSSProperties } from "react";

export interface CssPatternStyle {
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition?: string;
}

/** 見本とカードで同じ柄を描く。色には不透明度を含める。 */
export function buildCssPatternStyle(
  pattern: BgCssPattern,
  color: string,
): CssPatternStyle | null {
  switch (pattern) {
    case "dots":
      return {
        backgroundImage: `radial-gradient(${color} 1.5px, transparent 1.5px)`,
        backgroundSize: "12px 12px",
      };
    case "stripes":
      return {
        backgroundImage: `repeating-linear-gradient(45deg, ${color} 0, ${color} 1.5px, transparent 0, transparent 50%)`,
        backgroundSize: "10px 10px",
      };
    case "grid":
      return {
        backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`,
        backgroundSize: "12px 12px",
      };
    case "crosshatch":
      return {
        backgroundImage: `repeating-linear-gradient(45deg, ${color} 0, ${color} 1px, transparent 0, transparent 50%), repeating-linear-gradient(-45deg, ${color} 0, ${color} 1px, transparent 0, transparent 50%)`,
        backgroundSize: "10px 10px",
      };
    case "diamonds":
      return {
        backgroundImage: `repeating-linear-gradient(45deg, ${color} 0, ${color} 1px, transparent 0, transparent 50%), repeating-linear-gradient(-45deg, ${color} 0, ${color} 1px, transparent 0, transparent 50%)`,
        backgroundSize: "14px 14px",
        backgroundPosition: "0 0, 7px 0",
      };
    default:
      return null;
  }
}

/**
 * PlayerCard の cardStyle オブジェクトに展開する形式のパターンスタイルを返す。
 * SVGパターンはオーバーレイ div で描画するため空オブジェクトを返す。
 */
export function bgPatternStyleForCard(pattern: BgPattern | undefined): CSSProperties {
  if (!pattern || pattern === "none") return {};
  if (isSvgBgPattern(pattern)) return {};
  return buildCssPatternStyle(pattern, "var(--bb-pattern-color)") ?? {};
}

/**
 * SVGパターンオーバーレイ div のインラインスタイルを返す。
 */
export function svgPatternOverlayStyle(pattern: BgPattern): CSSProperties | null {
  if (!isSvgBgPattern(pattern)) return null;
  const meta = BG_SVG_PATTERN_META[pattern];
  return {
    backgroundImage: `url('/patterns/${meta.file}')`,
    backgroundSize: meta.size,
    backgroundRepeat: "repeat",
  };
}
