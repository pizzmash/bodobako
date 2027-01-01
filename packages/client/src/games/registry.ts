import { isGameId, type GameId, type GamePlayerView, type GameStateEntry } from "@bodobako/shared";
import { Bomb, FlaskRound, Ghost, TreePalm } from "lucide-react";
import { lazy, type ComponentType, type ReactNode } from "react";
import type { PlayerSlotProps } from "../components/GameSidebar/PlayerCard";
import type { GameLogItem } from "../hooks/useGameLog";
import { getBlokusPlayerColorMap, renderBlokusLogItemExtra } from "./blokus/sidebarExtras";
import { getCiaoCiaoPlayerColorMap } from "./ciao-ciao/sidebarExtras";
import { CoyoteEmblem } from "./coyote/CoyoteEmblem";
import { renderHyperRobotLogItemExtra } from "./hyper-robot/sidebarExtras";

export interface BoardLayout {
  active: boolean;
  preview: boolean;
  expanded: boolean;
  onExpand: (value: boolean) => void;
}

interface GameUI<K extends GameId> {
  Board: ComponentType<BoardLayout & { photoURLs: Record<string, string | undefined> }>;
  /** 盤面にも共通の表示テーマと色変数を適用する。未指定ならゲーム固有の配色を維持。 */
  supportsDarkMode?: boolean;
  PlayerSlot: ComponentType<PlayerSlotProps>;
  getPlayerColorMap?: (state: GamePlayerView<K>) => Record<string, string>;
  getSeatOrder?: (state: GamePlayerView<K>) => string[];
  mutedByDefault?: boolean;
  renderLogItemExtra?: (item: GameLogItem) => ReactNode;
  icon?: { component: ComponentType<{ className?: string }>; className: string };
}

const BlokusPlayerSlot = lazy(() => import("./blokus/BlokusPlayerSlot").then(m => ({ default: m.BlokusPlayerSlot })));

// 各ゲームの画面は対戦時に読み込む。未指定のアイコンには GameIdenticon を使用する。
const games: { [K in GameId]: GameUI<K> } = {
  coyote: {
    Board: lazy(() => import("./coyote/CoyoteBoard").then(m => ({ default: m.CoyoteBoard }))),
    PlayerSlot: lazy(() => import("./coyote/CoyotePlayerSlot").then(m => ({ default: m.CoyotePlayerSlot }))),
    icon: { component: CoyoteEmblem, className: "bg-[#101827] text-[#e8b86b] shadow-lg" },
  },
  aiuebattle: {
    Board: lazy(() => import("./aiuebattle/AiueBattleBoard").then(m => ({ default: m.AiueBattleBoard }))),
    PlayerSlot: lazy(() => import("./aiuebattle/AiueBattlePlayerSlot").then(m => ({ default: m.AiueBattlePlayerSlot }))),
  },
  "ciao-ciao": {
    Board: lazy(() => import("./ciao-ciao/CiaoCiaoBoard").then(m => ({ default: m.CiaoCiaoBoard }))),
    PlayerSlot: lazy(() => import("./ciao-ciao/CiaoCiaoPlayerSlot").then(m => ({ default: m.CiaoCiaoPlayerSlot }))),
    getPlayerColorMap: getCiaoCiaoPlayerColorMap,
  },
  citychase: {
    Board: lazy(() => import("./citychase/CitychaseBoard").then(m => ({ default: m.CitychaseBoard }))),
    PlayerSlot: lazy(() => import("./citychase/CitychasePlayerSlot").then(m => ({ default: m.CitychasePlayerSlot }))),
  },
  "sonic-restaurant": {
    Board: lazy(() => import("./sonic-restaurant/SonicRestaurantBoard").then(m => ({ default: m.SonicRestaurantBoard }))),
    PlayerSlot: lazy(() => import("./sonic-restaurant/SonicRestaurantPlayerSlot").then(m => ({ default: m.SonicRestaurantPlayerSlot }))),
  },
  blokus: {
    supportsDarkMode: true,
    Board: lazy(() => import("./blokus/BlokusBoard").then(m => ({ default: m.BlokusBoard }))),
    PlayerSlot: BlokusPlayerSlot,
    getPlayerColorMap: getBlokusPlayerColorMap,
    renderLogItemExtra: renderBlokusLogItemExtra,
  },
  "blokus-trigon": {
    supportsDarkMode: true,
    Board: lazy(() => import("./blokus-trigon/BlokusTrigonBoard").then(m => ({ default: m.BlokusTrigonBoard }))),
    PlayerSlot: BlokusPlayerSlot,
    getPlayerColorMap: getBlokusPlayerColorMap,
    renderLogItemExtra: item => renderBlokusLogItemExtra(item, true),
  },
  nana: {
    Board: lazy(() => import("./nana/NanaBoard").then(m => ({ default: m.NanaBoard }))),
    PlayerSlot: lazy(() => import("./nana/NanaPlayerSlot").then(m => ({ default: m.NanaPlayerSlot }))),
  },
  nyamens: {
    Board: lazy(() => import("./nyamens/NyaMensBoard").then(m => ({ default: m.NyaMensBoard }))),
    PlayerSlot: lazy(() => import("./nyamens/NyaMensPlayerSlot").then(m => ({ default: m.NyaMensPlayerSlot }))),
  },
  "hyper-robot": {
    Board: lazy(() => import("./hyper-robot/HyperRobotBoard").then(m => ({ default: m.HyperRobotBoard }))),
    PlayerSlot: lazy(() => import("./hyper-robot/HyperRobotPlayerSlot").then(m => ({ default: m.HyperRobotPlayerSlot }))),
    renderLogItemExtra: renderHyperRobotLogItemExtra,
  },
  bluffit: {
    Board: lazy(() => import("./bluffit/BluffitBoard")),
    PlayerSlot: lazy(() => import("./bluffit/BluffitPlayerSlot")),
  },
  hellapagos: {
    Board: lazy(() => import("./hellapagos/HellapagosBoard")),
    PlayerSlot: lazy(() => import("./hellapagos/HellapagosPlayerSlot")),
    icon: { component: TreePalm, className: "bg-teal-800 text-amber-200 shadow-lg" },
  },
  "time-bomb": {
    Board: lazy(() => import("./time-bomb/TimeBombBoard")),
    PlayerSlot: lazy(() => import("./time-bomb/TimeBombPlayerSlot")),
    icon: { component: Bomb, className: "bg-amber-400 text-slate-900 shadow-lg" },
  },
  quacks: {
    Board: lazy(() => import("./quacks/QuacksBoard")),
    PlayerSlot: lazy(() => import("./quacks/QuacksPlayerSlot")),
    getPlayerColorMap: view => Object.fromEntries(view.seats.map((p, i) => [p.id, ["#bc3731", "#245dae", "#e9be39", "#227a52"][i]])),
    getSeatOrder: view => view.seats.map(p => p.id),
    mutedByDefault: true,
    icon: { component: FlaskRound, className: "bg-emerald-900 text-amber-200 shadow-lg" },
  },
  geister: {
    supportsDarkMode: true,
    Board: lazy(() => import("./geister/Board")),
    PlayerSlot: lazy(() => import("./geister/PlayerSlot")),
    getSeatOrder: view => view.order,
    icon: { component: Ghost, className: "bg-teal-900 text-white" },
  },
};

export function getGameUI(id: string) {
  return isGameId(id) ? games[id] : undefined;
}

export function getPlayerColors<K extends GameId>({ gameId, state }: GameStateEntry<K>) {
  return games[gameId].getPlayerColorMap?.(state);
}

export function getSeatOrder<K extends GameId>({ gameId, state }: GameStateEntry<K>) {
  return games[gameId].getSeatOrder?.(state);
}
