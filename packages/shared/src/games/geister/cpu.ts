import type { GameCpu } from "../../types/game.js";
import type { Move, View } from "./definition.js";

// ASCII 24 の主採用モデル（release/main.py）。配置と評価に同じ24バイトを使う。
const weights = Array.from(":E^TY<?]T^YEB?BJ::]B]BKE", c => c.charCodeAt(0) - 80);

export function cpuSetup(random: () => number): number[] {
  const direction = [random(), random(), random()];
  const priorities = Array.from({ length: 8 }, (_, i) =>
    direction.reduce((sum, x, j) => sum + x * weights[3 * i + j], 0));
  return priorities.map((_, i) => i).sort((a, b) => priorities[a] - priorities[b]).slice(0, 4);
}

export interface Candidate {
  u: number; // 自分が下の座標。左上が0、右下が35
  v: number; // 脱出先は -1
  c: 1 | -1;
  h: 0 | 1;
  m: number;
}

// 相手については捕獲の有無だけで評価できる。
export function score({ u, v, c, h, m }: Candidate, blue: number[], red: number[]): number {
  const t = h * c;
  const features = [m, v, h * v, t * u, Math.floor(u / 6) * t, t * (v - u), m * h * v, c * m, v % 6 * h];
  const base = features.reduce((sum, x, i) => sum + weights[i] * x, 0);
  // Python の剰余に合わせ、負の差も 0..23 に収める。
  const field = (positions: number[], offset: number) =>
    positions.reduce((sum, p) => sum + weights[(u - p + offset + 48) % 24], 0);
  return base + field(blue, 6) - t * field(red, 0);
}

export function choose(candidates: Candidate[], blue: number[], red: number[], random: () => number) {
  const scores = candidates.map(move => score(move, blue, red));
  const best = Math.max(...scores);
  // 研究版の「合法手をシャッフルして argmax」と同じく同点手から一様に選ぶ。
  const ties = scores.flatMap((value, index) => value === best ? [index] : []);
  return ties[Math.floor(random() * ties.length)];
}

// 配置番号は4列、着手の座標は6列。配置時と対局中で同じ向きを使う。
function reflect(pos: number, width: number) {
  return pos + width - 1 - 2 * (pos % width);
}

function cpuStep(s: Readonly<View>, id: string, random: () => number) {
  const frame = (pos: number) => {
    if (pos === -1) return -1;
    const cell = s.order[0] === id ? pos : 35 - pos;
    return s.mirror ? reflect(cell, 6) : cell;
  };
  const own = s.pieces.filter(p => p.owner === id);
  const positions = (color: "blue" | "red") => own.flatMap(p =>
    p.color === color && p.pos !== null ? [frame(p.pos)] : []);
  const steps = s.legal;
  const candidates = steps.map(({ from, to }): Candidate => {
    const piece = own.find(p => p.pos === from)!;
    return {
      u: frame(from), v: frame(to), c: piece.color === "blue" ? 1 : -1, m: piece.moves,
      h: s.pieces.some(p => p.pos === to) ? 1 : 0,
    };
  });
  return steps[choose(candidates, positions("blue"), positions("red"), random)];
}

export const geisterCpu: GameCpu<View, Move> = {
  maxSeats: 1,
  canAct: (s, id) => !s.result && s.order.includes(id) && (!s.ready.includes(id) || s.turn === id),
  chooseMove(s, id, random) {
    if (!s.ready.includes(id)) {
      const blue = cpuSetup(random);
      return { type: "setup", blue: s.mirror ? blue.map(i => reflect(i, 4)) : blue };
    }
    return { type: "move", ply: s.ply, ...cpuStep(s, id, random) };
  },
};
