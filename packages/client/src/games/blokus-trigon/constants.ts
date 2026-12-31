import { GRID_COLS, GRID_ROWS } from "@bodobako/shared";

/** 三角形の盤面の SVG 座標。 */
export const TRI_SIDE = 22;
export const TRI_HEIGHT = TRI_SIDE * Math.sqrt(3) / 2;
export const BOARD_MARGIN = 8;
export const BOARD_SVG_WIDTH = (GRID_COLS + 1) / 2 * TRI_SIDE + BOARD_MARGIN * 2;
export const BOARD_SVG_HEIGHT = GRID_ROWS * TRI_HEIGHT + BOARD_MARGIN * 2;
