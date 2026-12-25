import { GRID_COLS, GRID_ROWS, isValidCell } from "@bodobako/shared";
import { describe, expect, it } from "vitest";
import { BOARD_MARGIN, BOARD_SVG_HEIGHT, BOARD_SVG_WIDTH } from "../constants";
import { svgToCell, triCenter } from "../triUtil";

describe("トライゴンの座標変換", () => {
  it("上向き・下向き・外周を含む全ての候補点が自身のマスに戻る", () => {
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        if (!isValidCell(row, col)) continue;
        const { cx, cy } = triCenter(row, col);
        for (const dx of [-1, 0, 1]) {
          expect(svgToCell(cx + dx, cy)).toEqual({ row, col });
        }
      }
    }
  });

  it("盤外のタップを隣のマスに丸めない", () => {
    expect(svgToCell(BOARD_MARGIN, BOARD_MARGIN)).toBeNull();
    expect(svgToCell(BOARD_SVG_WIDTH, BOARD_SVG_HEIGHT)).toBeNull();
  });
});
