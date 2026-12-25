import clsx from "clsx";
import { Gamepad2, Users } from "lucide-react";
import { APP_HEADER_HEIGHT_MOBILE, MOBILE_TAB_BAR_HEIGHT, MOBILE_TAB_BAR_WIDTH } from "../lib/constants";
import { Z } from "../styles/tokens";

type MobileTab = "game" | "sidebar";

const TAB_LABELS: Record<MobileTab, string> = {
  game: "ゲーム",
  sidebar: "プレイヤー",
};

interface MobileTabBarProps {
  position: "bottom" | "right";
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
}

export function MobileTabBar({ position, activeTab, onTabChange }: MobileTabBarProps) {
  const side = position === "right";
  return (
    <div
      className={clsx(
        "fixed bottom-0 right-0 flex bg-white border-slate-200",
        side ? "flex-col border-l" : "left-0 border-t",
      )}
      style={{
        ...(side
          ? { width: MOBILE_TAB_BAR_WIDTH, top: `var(--app-header-height, ${APP_HEADER_HEIGHT_MOBILE}px)` }
          : { height: MOBILE_TAB_BAR_HEIGHT }),
        zIndex: Z.gameMobileTab,
      }}
    >
      {(["game", "sidebar"] as const).map((tab) => {
        const active = activeTab === tab;
        return (
          <button
            key={tab}
            aria-pressed={active}
            className={clsx(
              "flex-1 border-none cursor-pointer flex flex-col items-center justify-center gap-0.5 text-[11px]",
              side ? "border-l-2" : "border-t-2",
              active
                ? "bg-indigo-500/[0.08] text-indigo-500 font-bold border-indigo-500"
                : "bg-transparent text-slate-500 font-medium border-transparent",
            )}
            onClick={() => onTabChange(tab)}
          >
            {tab === "game" ? <Gamepad2 size={20} /> : <Users size={20} />}
            {TAB_LABELS[tab]}
          </button>
        );
      })}
    </div>
  );
}
