/**
 * カードコンポーネント
 */

import type { Card } from "@bodobako/shared";
import type { CSSProperties } from "react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Z } from "../../styles/tokens";
import { LAYOUT, styles } from "./constants";

interface CardComponentProps {
  card: Card;
  onClick?: () => void;
  disabled?: boolean;
  isNew?: boolean;
  size?: "normal" | "small" | "compact";
  count?: number;
  style?: CSSProperties;
  hideLogo?: boolean;
}

export const CardComponent = React.memo(function CardComponent({
  card,
  onClick,
  disabled = false,
  isNew = false,
  size = "normal",
  count,
  style = {},
  hideLogo = false,
}: CardComponentProps) {
  const isSmall = size === "small";
  const compact = size === "compact";
  const width = isSmall ? LAYOUT.cardWidthSmall : LAYOUT.cardWidth;
  const height = isSmall ? LAYOUT.cardHeightSmall : LAYOUT.cardHeight;
  const isTorikeshi = card === "とりけし";
  const gold = isTorikeshi && count !== 0;
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const handleClick = useCallback(() => {
    if (!onClick) return;

    if (disabled) {
      // PCでは選択できない札をクリックしたときに札を揺らす。
      setIsShaking(true);
      shakeTimerRef.current = setTimeout(() => setIsShaking(false), 500);
      return;
    }

    // 選択可能な場合は通常のクリックハンドラを実行
    onClick();
  }, [onClick, disabled]);

  const cardStyle: CSSProperties = {
    ...styles.card,
    width: compact ? "100%" : width,
    height: compact ? "100%" : height,
    flexShrink: 0,
    cursor: onClick && !(compact && disabled) ? "pointer" : "default",
    pointerEvents: isShaking ? "none" : undefined,
    ...(isNew && !isSmall
      ? { animation: "sr-new-card-flash 1s ease-out" }
      : {}),
    ...(gold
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
    ...(count === 0 ? { borderStyle: "dashed", boxShadow: "none" } : {}),
    ...style,
  };

  const contentStyle: CSSProperties = {
    ...styles.cardContent,
    fontSize: compact
      ? (isTorikeshi ? "var(--sr-cancel-size)" : "var(--sr-face-size)")
      : isSmall
      ? (isTorikeshi ? "0.875rem" : "1.25rem")
      : (isTorikeshi ? "1.25rem" : "1.875rem"),
    ...(gold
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
    ...(gold
      ? {
          color: "rgba(255, 255, 255, 0.5)",
          zIndex: Z.srPlayerInfo,
        }
      : {}),
  };

  const face = (
    <>
      {gold && <div className="sr-burst-effect" />}
      <span style={contentStyle}>{card}</span>
      {!hideLogo && count !== 0 && <div className="sr-card-logo" style={logoStyle}>音速飯点</div>}
      {isTorikeshi && size === "normal" && (
        <div
          className="absolute bottom-2 right-2 text-base text-white opacity-50"
          style={{ zIndex: Z.srPlayerInfo }}
        >
          ⊗
        </div>
      )}
      {count !== undefined && <small className="sr-card-count">×{count}</small>}
    </>
  );

  if (!onClick) return <div style={cardStyle}>{face}</div>;
  return (
    <button
      type="button"
      onClick={handleClick}
      style={cardStyle}
      disabled={compact && disabled}
      aria-label={count !== undefined ? `${card} ${count}枚` : undefined}
      data-empty={compact ? count === 0 : undefined}
      data-stack={count !== undefined && count > 1 ? true : undefined}
      className={compact
        ? (isTorikeshi ? "sr-cancel-card" : undefined)
        : `${!isSmall ? "sr-hand-card" : ""} ${isShaking ? "sr-shaking" : ""}`}
    >
      {face}
    </button>
  );
});
