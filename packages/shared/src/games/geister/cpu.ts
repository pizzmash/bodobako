import type { GameCpu } from "../../types/game.js";
import type { Move, View } from "./definition.js";

// release/tiny.py（139 B）。同じ値を初期配置と移動先の評価に使う。
const a = Array.from("M6H0ILLU<MU`H<.<dU6PEIFY", c => c.charCodeAt(0));

function reflect(pos: number, width: number) {
  return pos + width - 1 - 2 * (pos % width);
}

export function scores(s: Readonly<View>, id: string) {
  const frame = (pos: number) => {
    const cell = s.order[0] === id ? pos : 35 - pos;
    return s.mirror ? reflect(cell, 6) : cell;
  };
  return s.legal.map(({ from, to }) => {
    const piece = s.pieces.find(p => p.pos === from)!;
    const u = frame(from);
    const v = to === -1 ? -1 : frame(to);
    const c = piece.color === "blue" ? 1 : -1;
    const h = Number(s.pieces.some(p => p.pos === to));
    // 脱出先 -1 の剰余は Python と同じ 23 にする。
    return a[(v + 24) % 24] + 2 * (c * h * u - v) - piece.moves;
  });
}

export const geisterCpu: GameCpu<View, Move> = {
  maxSeats: 1,
  canAct: (s, id) => !s.result && s.order.includes(id) && (!s.ready.includes(id) || s.turn === id),
  chooseMove(s, id, random) {
    if (!s.ready.includes(id)) {
      // 同一配置になる列もまとめず、6列から等確率で選ぶ。
      const col = Math.floor(random() * 6);
      const blue = [0, 6, 12, 18].map(offset => a[col + offset] % 8);
      return { type: "setup", blue: s.mirror ? blue.map(i => reflect(i, 4)) : blue };
    }
    const values = scores(s, id);
    const best = Math.max(...values);
    const ties = s.legal.filter((_, i) => values[i] === best);
    return { type: "move", ply: s.ply, ...ties[Math.floor(random() * ties.length)] };
  },
};
