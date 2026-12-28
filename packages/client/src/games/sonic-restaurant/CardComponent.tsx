/**
 * カードコンポーネント
 */

import type { Card } from "@bodobako/shared";
import type { CSSProperties } from "react";
import React from "react";
import { Z } from "../../styles/tokens";
import { LAYOUT, styles } from "./constants";

interface CardComponentProps {
  card: Card;
  onClick?: () => void;
  disabled?: boolean;
  isNew?: boolean;
  size?: "normal" | "small" | "compact";
  isShaking?: boolean;
  style?: CSSProperties;
  hideLogo?: boolean;
}

export const CardComponent = React.memo(function CardComponent({
  card,
  onClick,
  disabled = false,
  isNew = false,
  size = "normal",
  isShaking = false,
  style = {},
  hideLogo = false,
}: CardComponentProps) {
  const isSmall = size === "small";
  const compact = size === "compact";
  const width = isSmall ? LAYOUT.cardWidthSmall : LAYOUT.cardWidth;
  const height = isSmall ? LAYOUT.cardHeightSmall : LAYOUT.cardHeight;
  const isTorikeshi = card === "とりけし";

  const cardStyle: CSSProperties = {
    ...styles.card,
    width: compact ? "var(--sr-card-width, 100%)" : width,
    height: compact ? "var(--sr-card-height, 100%)" : height,
    flexShrink: 0,
    cursor: onClick && !disabled ? "pointer" : "default",
    ...(isNew && !isSmall
      ? { animation: "sr-new-card-flash 1s ease-out" }
      : {}),
    ...(isTorikeshi
      ? {
          backgroundColor: "#FFD700",
          borderColor: "#ffffff",
          overflow: "hidden",
        }
      : {}),
    ...(compact ? {
      borderWidth: "var(--sr-card-border, 2px)",
      borderRadius: "var(--sr-card-radius, 9px)",
      transition: "box-shadow 120ms, transform 80ms",
    } : {}),
    ...style,
  };

  const contentStyle: CSSProperties = {
    ...styles.cardContent,
    fontSize: compact
      ? (isTorikeshi ? "var(--sr-cancel-size)" : "var(--sr-face-size)")
      : isSmall
      ? (isTorikeshi ? "0.875rem" : "1.25rem")
      : (isTorikeshi ? "1.25rem" : "1.875rem"),
    ...(isTorikeshi
      ? {
          color: "#ffffff",
          textShadow: "0 2px 2px rgba(0,0,0,0.5)",
          position: "relative",
          zIndex: Z.srPlayerInfo,
        }
      : {}),
  };

  const logoStyle: CSSProperties = {
    ...styles.cardLogo,
    fontSize: isSmall ? "0.375rem" : "0.5rem",
    ...(compact ? { top: "4%", left: "7%", fontSize: "var(--sr-logo-size, 6px)" } : {}),
    ...(isTorikeshi
      ? {
          color: "rgba(255, 255, 255, 0.5)",
          zIndex: Z.srPlayerInfo,
        }
      : {}),
  };

  const face = (
    <>
      {isTorikeshi && <div className="sr-burst-effect" />}
      <span style={contentStyle}>{card}</span>
      {!hideLogo && <div className="sr-card-logo" style={logoStyle}>音速飯点</div>}
      {isTorikeshi && size === "normal" && (
        <div
          className="absolute bottom-2 right-2 text-base text-white opacity-50"
          style={{ zIndex: Z.srPlayerInfo }}
        >
          ⊗
        </div>
      )}
    </>
  );

  if (!onClick) return <div style={cardStyle}>{face}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      style={cardStyle}
      disabled={disabled}
      aria-label={card}
      className={isShaking ? "sr-hand-card sr-shaking" : "sr-hand-card"}
    >
      {face}
    </button>
  );
});
