import { GAME_SIDEBAR_WIDTH } from "../lib/constants";
import { useBreakpoint, useMediaQuery } from "./useBreakpoint";
import { useIsMobile } from "./useIsMobile";

/** 横持ちでは高さを削らず、プレイヤー欄は右端のタブから開く。 */
function useLandscapeTabs() {
  return useMediaQuery("(orientation: landscape) and (min-width: 520px) and (max-width: 1023px) and (max-height: 540px)");
}

export function useGameTabs() {
  const mobile = useIsMobile();
  const landscape = useLandscapeTabs();
  return landscape ? "right" : mobile ? "bottom" : null;
}

/** 横持ちのスマホ、または右のプレイヤー欄を除いた盤面の幅が通常表示の必要幅に満たない場合。 */
export function useCompactGame(minWidth = 640): boolean {
  const landscape = useLandscapeTabs();
  const wide = useBreakpoint(minWidth + GAME_SIDEBAR_WIDTH);
  return landscape || !wide;
}
