import type { ReactNode } from "react";
import { APP_HEADER_HEIGHT, GAME_SIDEBAR_WIDTH } from "../lib/constants";
import { Z } from "../styles/tokens";

interface GameSidebarProps {
  children: ReactNode;
}

export function GameSidebar({ children }: GameSidebarProps) {
  return (
    <aside
      aria-label="プレイヤーとゲームログ"
      className="bb fixed right-0 bg-[var(--bb-canvas)] border-l border-[var(--line)] overflow-y-auto"
      style={{
        top: `var(--game-sidebar-top, var(--app-header-height, ${APP_HEADER_HEIGHT}px))`,
        bottom: 0,
        width: GAME_SIDEBAR_WIDTH,
        zIndex: Z.gameSidebar,
      }}
    >
      {children}
    </aside>
  );
}
