import { PIECES, TRIGON_PIECES } from "@bodobako/shared";
import { describe, expect, it } from "vitest";
import { pieceOutline, piecePath, placedPieces } from "../pieceGeometry";

describe("ブロックスのピースの輪郭", () => {
  it("辺でつながる同色だけをまとめ、角で接する駒や辺で接する別の色は分ける", () => {
    const grid = [
      [4, 0, 4, 3],
      [0, 4, 4, 0],
    ];
    const pieces = placedPieces(grid, false);
    expect(pieces.map(p => [p.colorIndex, p.cells.length])).toEqual([[3, 1], [3, 3], [2, 1]]);
    // L字の外周は8辺。右上と左下のマスを区切る線はない。
    expect(pieceOutline(pieces[1].cells)).toHaveLength(8);
    expect(grid[0][0]).toBe(4);
  });

  it("三角形の上下は底辺を共有するときだけ同じ駒に含め、盤外を除く", () => {
    const grid = [
      [-1, 1, 0, 0, 2],
      [-1, 1, 0, 0, 2],
    ];
    const pieces = placedPieces(grid, true);
    expect(pieces.map(p => [p.colorIndex, p.cells.length])).toEqual([[0, 1], [1, 2], [0, 1]]);
    expect(pieceOutline(pieces[1].cells, 0)).toHaveLength(4);
  });

  for (const [name, pieces] of [["四角", PIECES], ["三角", TRIGON_PIECES]] as const) {
    it(`${name}の全ピースの全ての回転・反転で、内部の辺を含まない1つの閉じた輪郭を描く`, () => {
      for (const piece of pieces) {
        for (const variant of piece.variants) {
          const parity = "baseParity" in variant ? variant.baseParity : undefined;
          const grid = Array.from({ length: 20 }, () => Array<number>(20).fill(0));
          for (const [r, c] of variant.cells) grid[8 + r][8 + c + (parity ?? 0)] = 1;
          expect(placedPieces(grid, parity !== undefined)).toHaveLength(1);
          const outline = pieceOutline(variant.cells, parity);
          expect(new Set(outline.map(p => p.toString())).size).toBe(outline.length);
          const path = piecePath(variant.cells, 30, parity);
          expect(path.match(/M/g)).toHaveLength(1);
          expect(path.endsWith("Z")).toBe(true);
          // 格子上の単位面積は正方形も半辺を横幅の単位とする三角形も1。
          let twiceArea = 0;
          for (let i = 0; i < outline.length; i++) {
            const [x, y] = outline[i];
            const [u, v] = outline[(i + 1) % outline.length];
            twiceArea += x * v - y * u;
            const squaredLength = parity === undefined ? (u - x) ** 2 + (v - y) ** 2 : ((u - x) ** 2 + 3 * (v - y) ** 2) / 4;
            expect(squaredLength).toBe(1);
          }
          expect(twiceArea).toBe(2 * piece.size);
        }
      }
    });
  }
});
