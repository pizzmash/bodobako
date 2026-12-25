/**
 * 完成メニューバナー
 */

import React from "react";
import { Z } from "../../styles/tokens";
import { C } from "./constants";

interface CompletedDishBannerProps {
  dishName: string | null;
  compact?: boolean;
}

export const CompletedDishBanner = React.memo(function CompletedDishBanner({ dishName, compact }: CompletedDishBannerProps) {
  if (!dishName) return null;

  return (
    <div
      className={compact ? "sr-compact-dish" : "absolute top-6 left-1/2 -translate-x-1/2"}
      style={{
        zIndex: Z.srDishBanner,
        animation: compact ? undefined : "sr-dish-complete 0.6s ease-out forwards",
      }}
    >
      <div
        className={`inline-block text-white rounded-full font-black italic tracking-wide ${compact ? "px-2 py-1" : "px-8 py-3 text-2xl"}`}
        style={{
          background: C.primary,
          boxShadow: `0 4px 16px ${C.primary}66`,
          border: `${compact ? 2 : 4}px solid ${C.white}`,
        }}
      >
        完成: <span className={compact ? "whitespace-nowrap" : undefined}>{dishName}！</span>
      </div>
    </div>
  );
});
