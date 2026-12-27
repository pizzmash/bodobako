import type { Direction, HyperRobotState, RobotColor } from "../../packages/shared/src/games/hyper-robot/types";
import { simulateRobotMove } from "../../packages/shared/src/games/hyper-robot/logic";

const directions: Direction[] = ["left", "up", "right", "down"];
const colors: RobotColor[] = ["red", "yellow", "green", "blue", "silver"];

// E2E専用。配信されたランダム盤面から1体だけで到達できる経路を探す。
// 見つからない問題は画面上で全員パスする。テスト用に盤面や手をサーバーに注入しない。
export function findRoute(state: HyperRobotState) {
  const target = state.currentTarget!;
  for (const color of target.color === "rainbow" ? colors : [target.color]) {
    const queue = [{ position: state.robots[color], moves: [] as Direction[] }];
    const seen = new Set<number>();
    for (const { position, moves } of queue) {
      for (const dir of directions) {
        const to = simulateRobotMove(
          { ...state.robots, [color]: position }, state.rightWalls, state.bottomWalls, color, dir,
        );
        if (to.row === position.row && to.col === position.col) continue;
        if (to.row === target.position.row && to.col === target.position.col) return { color, moves: [...moves, dir] };
        const key = to.row * 16 + to.col;
        if (!seen.has(key) && moves.length < 49) {
          seen.add(key);
          queue.push({ position: to, moves: [...moves, dir] });
        }
      }
    }
  }
  return null;
}
