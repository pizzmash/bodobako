import type { BlokusMove } from "@bodobako/shared";
import type { ReplayStep } from "@bodobako/shared/testing";
import type { Scene } from "./scenes";

const playerIds = ["a", "b", "c", "d"];

// 各色8手。盤上に4色が混在し、使用済みと未使用のピースが両方残る局面。
function midgame(gameId: "blokus" | "blokus-trigon", moves: [number, number, number, number][]): Scene {
  const steps = moves.map(([pieceId, variantIndex, row, col], i): ReplayStep<BlokusMove> => ({
    playerId: playerIds[i % 4], move: { pieceId, variantIndex, row, col },
  }));
  return { gameId, playerIds, seed: 1, id: "midgame", title: "4人・中盤の配置", viewer: "a", steps };
}

export const blokusScenes = [
  midgame("blokus", [
    [5, 0, 0, 0], [5, 0, 0, 18], [7, 4, 19, 18], [14, 7, 18, 1],
    [15, 7, 3, 3], [14, 1, 3, 17], [1, 1, 16, 16], [9, 5, 17, 4],
    [8, 1, 7, 2], [11, 3, 5, 14], [3, 0, 15, 14], [10, 3, 15, 6],
    [17, 0, 10, 4], [7, 0, 1, 14], [19, 3, 13, 16], [8, 1, 13, 2],
    [10, 3, 13, 4], [10, 3, 6, 11], [4, 3, 13, 12], [12, 0, 12, 9],
    [16, 1, 8, 5], [0, 0, 2, 12], [13, 0, 12, 10], [13, 0, 17, 8],
    [7, 0, 1, 5], [17, 0, 8, 15], [2, 0, 19, 15], [0, 0, 15, 10],
    [12, 0, 5, 7], [8, 1, 11, 14], [15, 2, 9, 13], [2, 0, 16, 12],
  ]),
  midgame("blokus-trigon", [
    [5, 2, 5, 8], [5, 3, 6, 25], [8, 3, 11, 26], [15, 7, 11, 7],
    [16, 11, 6, 12], [15, 2, 4, 26], [1, 2, 9, 25], [10, 4, 14, 5],
    [8, 3, 8, 13], [12, 0, 8, 27], [3, 0, 10, 21], [9, 11, 11, 3],
    [18, 2, 8, 6], [7, 0, 5, 20], [19, 5, 12, 20], [8, 4, 9, 10],
    [10, 5, 6, 16], [11, 8, 7, 31], [5, 5, 11, 29], [12, 0, 8, 1],
    [17, 2, 7, 20], [0, 0, 3, 29], [13, 1, 15, 24], [14, 1, 11, 13],
    [9, 0, 4, 6], [18, 2, 2, 20], [2, 1, 10, 32], [1, 1, 13, 8],
    [12, 0, 1, 8], [8, 5, 9, 23], [16, 3, 13, 15], [3, 0, 16, 9],
  ]),
];
