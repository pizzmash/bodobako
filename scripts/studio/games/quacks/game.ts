import { quacksDefinition as game } from "../../../../packages/shared/src/games/quacks/definition.js";
import * as q from "../../../../packages/shared/src/games/quacks/public.js";
import type { Move, State, View } from "../../../../packages/shared/src/games/quacks/types.js";
import { drawFor, runtime, type Draw } from "../../core/draw.js";
import type { Cast } from "../../core/room.js";

export { q, game, runtime };
export type { Move, State, View, Draw, Cast };

export function drawSeats(cast: Cast) {
  const ids = Object.keys(cast);
  if (ids.some((id) => ["NARRATOR", "PUBLIC"].includes(id))) throw Error("予約済みのIDです");
  return drawFor(ids, game.minPlayers, game.maxPlayers!);
}

export function start(draw: Draw) {
  const ids = [...draw.entrants];
  const seats = runtime(draw, "seats");
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(seats.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const rng = runtime(draw);
  return { ids, rng, state: game.createInitialState(ids, ids[0], rng) };
}

// 収録用の標準卓は基本面・セット1・通常進行。席や乱数を入力で上書きできない。
export function command(view: View, action: string): Move | null {
  if (!view.prompt || !view.ticket) return null;
  const t = view.ticket;
  if (view.prompt.kind === "setup" && action === "start") return { ...t, type: "start", settings: q.defaults };
  if (view.prompt.kind === "buy" && /^buy(?: \S+){0,2}$/.test(action)) {
    const items = action
      .split(" ")
      .slice(1)
      .map((c) => c.replace("オレンジ", "橙"));
    if (items.every(q.isChip)) return { ...t, type: "buy", items };
    return null;
  }
  if (!view.prompt.options.some((o) => o.key === action)) return null;
  return { ...t, type: "choose", choice: action };
}

export function choices(v: View, me: q.Seat): string[] {
  const p = v.prompt;
  if (!p) return [];
  if (p.kind === "setup") return ["start 基本面 セット1 通常 A席開始"];
  if (p.kind === "buy") {
    const items = q.chips.filter((c) => !q.purchaseBlock(v.board, me, [], c));
    return [
      "buy の後に半角空白で0〜2枚。色は別・合計予算以内。単品の価格と在庫",
      ...items.map((c) => `${c}=${q.price(v.board.settings.books, c)}(残${v.board.stock[c]})`),
    ];
  }
  return p.options.map((o) => [o.key, o.label, o.detail].filter(Boolean).join(" "));
}
