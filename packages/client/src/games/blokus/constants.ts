import { BLOKUS_BOARD_SIZE, type BlokusState, type BlokusTrigonState } from "@bodobako/shared";

export type TableState = BlokusState | BlokusTrigonState;

/** 盤、手元、プレイヤー欄、ログで同じ色を使う。 */
export const BLOKUS_COLORS = [
  { fill: "#2875ed", label: "青" },
  { fill: "#f5af16", label: "黄" },
  { fill: "#ef4841", label: "赤" },
  { fill: "#1eb474", label: "緑" },
] as const;

/** 正方形の盤面の SVG 座標。拡大や画面幅によらず同じ単位で描画・判定する。 */
export const CELL_SIZE = 30;
export const BOARD_PADDING = 10;
export const BOARD_PX = CELL_SIZE * BLOKUS_BOARD_SIZE + BOARD_PADDING * 2;
