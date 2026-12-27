import { describe, expect, it } from "vitest";
import { assembleBoard, isCenter } from "../board.js";
import { simulateRobotMove } from "../logic.js";

type Arrangement = Parameters<typeof assembleBoard>[0];

function* arrangements(): Generator<Arrangement> {
  const pieces = [0, 1, 2, 3] as const;
  for (const a of pieces) for (const b of pieces) {
    if (a === b) continue;
    for (const c of pieces) {
      if (c === a || c === b) continue;
      const d = pieces.find((i) => i !== a && i !== b && i !== c)!;
      yield [a, b, c, d];
    }
  }
}

const vectors = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] } as const;
const pos = (cell: number) => ({ row: Math.floor(cell / 16), col: cell % 16 });

describe("16×16盤面の全24配置", () => {
  it("各目標は中央以外の一意なマスにあり、縦と横に壁が1枚ずつある", () => {
    const boards = [...arrangements()];
    expect(boards).toHaveLength(24);
    for (const order of boards) {
      const { targets, rightWalls, bottomWalls } = assembleBoard(order);
      expect(new Set(targets.map(({ position }) => position.row * 16 + position.col)).size).toBe(17);
      for (const { position } of targets) {
        const { row, col } = position;
        expect(isCenter(position)).toBe(false);
        expect([rightWalls[row][col], rightWalls[row][col - 1]].filter(Boolean)).toHaveLength(1);
        expect([bottomWalls[row][col], bottomWalls[row - 1]?.[col]].filter(Boolean)).toHaveLength(1);
      }
    }
  });

  it("全252マスからの4方向の移動で、経路上は通れて停止位置の1マス先でだけ遮られる", () => {
    let checked = 0;
    for (const order of arrangements()) {
      const { rightWalls, bottomWalls } = assembleBoard(order);
      for (let cell = 0; cell < 256; cell++) {
        const red = pos(cell);
        if (isCenter(red)) continue;
        const others = [10, 54, 95, 190, 246].filter((i) => i !== cell).slice(0, 4);
        const robots = { red, blue: pos(others[0]), yellow: pos(others[1]), green: pos(others[2]), silver: pos(others[3]) };
        for (const direction of Object.keys(vectors) as (keyof typeof vectors)[]) {
          const [dr, dc] = vectors[direction];
          const to = simulateRobotMove(robots, rightWalls, bottomWalls, "red", direction);
          const length = Math.abs(red.row - to.row) + Math.abs(red.col - to.col);
          if (to.row !== red.row + dr * length || to.col !== red.col + dc * length) {
            throw new Error(`移動方向が不正です ${order} / ${cell} / ${direction}`);
          }
          // 連続する2マスの境界は、進行方向にかかわらず左または上のマスに格納される。
          for (let i = 1; i <= length + 1; i++) {
            const row = red.row + i * dr;
            const col = red.col + i * dc;
            const blocked = row < 0 || row > 15 || col < 0 || col > 15 || isCenter({ row, col })
              || others.includes(row * 16 + col)
              || (dr ? bottomWalls[Math.min(row, row - dr)][col] : rightWalls[row][Math.min(col, col - dc)]);
            if (blocked !== (i === length + 1)) {
              throw new Error(`停止位置が不正です ${order} / ${cell} / ${direction} / 距離${length}`);
            }
          }
          checked++;
        }
      }
    }
    expect(checked).toBe(24 * 252 * 4);
  });
});
