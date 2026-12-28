/**
 * メニューサイドバー（お品書き）
 */

import { MENUS } from "@bodobako/shared";
import { BookOpen, Utensils } from "lucide-react";
import React from "react";
import { Z } from "../../styles/tokens";
import { C, LAYOUT, styles } from "./constants";

export const MenuSidebar = React.memo(function MenuSidebar() {
  return (
    <aside
      className="h-full min-h-0 flex flex-col shadow-lg"
      style={{
        width: LAYOUT.sidebarWidth,
        backgroundColor: "#ffffff",
        padding: "1rem 0.375rem 0.5rem",
        zIndex: Z.srGameSidebar,
      }}
    >
      {/* ゲームタイトル看板 */}
      <div className="mb-0.5">
        <div style={styles.titleSign}>
          <div style={styles.titleInner}>
            <div className="flex items-center justify-center gap-0.5 mb-0">
              <Utensils size={10} />
              <span
                style={{
                  fontSize: "0.4375rem",
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  color: C.white,
                }}
              >
                オンソクハンテン
              </span>
              <span style={{ fontSize: "0.625rem" }}>🥘</span>
            </div>
            <h1 style={styles.titleMain}>音速飯点</h1>
            <div className="flex justify-center items-center gap-0.5 mt-0">
              <div
                className="h-px opacity-50"
                style={{ width: "0.375rem", backgroundColor: C.accentYellow }}
              />
              <span style={styles.titleSub}>Sonic Chinese Restaurant</span>
              <div
                className="h-px opacity-50"
                style={{ width: "0.375rem", backgroundColor: C.accentYellow }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* お品書きヘッダー */}
      <div style={styles.menuHeader}>
        <BookOpen size={12} />
        <h2 style={styles.menuTitle}>お品書き</h2>
      </div>

      {/* メニューリスト */}
      <ul aria-label="お品書き" className="flex-1 min-h-0 overflow-y-auto pr-0.5 flex flex-col gap-0.5">
        {MENUS.map(([cards, menuName]) => (
          <li key={menuName} className="rounded-sm bg-gray-50 px-1 py-1 leading-[1.2]">
            <p className="text-sm leading-[1.2] font-bold italic text-gray-700">{menuName}</p>
            <p className="mt-px text-[0.6875rem] font-medium text-gray-500">{cards.join(" + ")}</p>
          </li>
        ))}
      </ul>
    </aside>
  );
});
