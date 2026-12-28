import { createHmac, randomBytes } from "node:crypto";
import type { GameRuntime } from "../../../packages/shared/src/types/game.js";

export interface Draw {
  seed: string;
  epoch: number;
  entrants: string[];
}

export function drawFor(entrants: string[], min: number, max: number): Draw {
  if (entrants.some(id => !/^[A-Z][A-Z0-9_]{0,19}$/.test(id)) ||
      new Set(entrants).size !== entrants.length || entrants.length < min ||
      entrants.length > max) throw Error("参加者を確認してください");
  return { seed: randomBytes(32).toString("hex"), epoch: Date.now(), entrants };
}

// 順番決めとゲームに別の列を使う。シードは対戦中の View には載せない。
export function runtime(draw: Draw, stream = "game"): GameRuntime {
  let n = 0, time = draw.epoch;
  return {
    random: () => createHmac("sha256", Buffer.from(draw.seed, "hex"))
      .update(stream + "/" + n++).digest().readUIntBE(0, 6) / 2 ** 48,
    now: () => time++,
  };
}
