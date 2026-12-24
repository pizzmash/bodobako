import type { GameDefinition, GameRuntime } from "../types/game.js";

export interface ReplayStep<Move = unknown> {
  playerId: string;
  move: Move;
}

export interface Replay<Move = unknown> {
  seed: number;
  playerIds: string[];
  hostId?: string;
  steps: readonly ReplayStep<Move>[];
}

/** 開発用の再生ごとに独立した乱数列を作る。通常対戦では使わない。 */
export function fixedRuntime(seed: number): GameRuntime {
  let value = seed >>> 0;
  let time = Date.UTC(2026, 0, 1);
  return {
    random: () => {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 0x100000000;
    },
    now: () => time++,
  };
}

/** Worker と同じ入力検査で先頭から再生。記録するのはテスト用の席と手だけ。 */
export function replayGame<State, Move>(def: GameDefinition<State, Move>, replay: Replay<Move>): State {
  const { seed, playerIds, hostId = playerIds[0], steps } = replay;
  if (playerIds.length < def.minPlayers || (def.maxPlayers != null && playerIds.length > def.maxPlayers)
    || !playerIds.includes(hostId) || new Set(playerIds).size !== playerIds.length) {
    throw new Error(`${def.id} の参加者が不正です`);
  }
  const runtime = fixedRuntime(seed);
  let state = def.createInitialState([...playerIds], hostId, runtime);
  for (const [index, step] of steps.entries()) {
    const move = def.parseMove ? def.parseMove(step.move) : step.move;
    if (!playerIds.includes(step.playerId) || def.getStatus(state) !== "playing"
      || move === null || !def.validateMove(state, move, step.playerId)) {
      throw new Error(`${def.id} の ${index + 1} 手目が不正です`);
    }
    state = def.applyMove(state, move, step.playerId, runtime);
  }
  return state;
}
