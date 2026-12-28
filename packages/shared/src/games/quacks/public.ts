import {
  chipName,
  color,
  price,
  track,
  tubeRewards,
  unlock,
  value,
  type Chip,
  type Color,
  type Settings,
} from "./table.js";
import type { Board, Placement, RedOrder, Seat } from "./types.js";

export * from "./table.js";
export type { Board, Seat, Command, Option, Prompt, RoundRecord, Placement, RedOrder } from "./types.js";

export function end(p: Seat) {
  return p.pot.at(-1)?.pos ?? p.origin;
}
export function result(p: Seat) {
  return track[end(p) + 1];
}
export function count(p: Seat, c: Color) {
  return p.pot.filter((t) => color(t.chip) === c).length;
}
export function inStock(b: Board, chip: Chip) {
  return color(chip) !== "白" && unlock(color(chip)) <= b.round && b.stock[chip] > 0;
}
export function cost(b: Board, items: Chip[]) {
  return items.reduce((total, chip) => total + price(b.settings.books, chip), 0);
}
export function purchaseBlock(b: Board, p: Seat, selected: Chip[], chip: Chip) {
  const c = color(chip);
  if (c === "白") return "購入不可";
  if (unlock(c) > b.round) return `第${unlock(c)}回`;
  if (!b.stock[chip]) return "売切";
  if (selected.some((t) => color(t) === c)) return "同色";
  const shortage = cost(b, [...selected, chip]) - result(p).coins;
  if (shortage > 0) return `${shortage}不足`;
  return selected.length >= 2 ? "上限2枚" : "";
}

export function tubePreview(b: Board, p: Seat, payment = 0) {
  const reward = tubeRewards[p.tube + 1];
  if (!reward) return "完了";
  if (typeof reward === "number") return `勝利点＋${reward}`;
  if (reward === "ルビー") return b.rubies + payment > 0 ? "ルビー1個" : "ルビー（在庫なし）";
  return chipName(reward) + (unlock(color(reward)) > b.round ? "（未解禁）" : !b.stock[reward] ? "（売切）" : "");
}

/** 同じ着地になる候補は効果が少ない順、同数なら倍率優先で最初の1件を残す。 */
export function placements(b: Board, p: Seat, chip: Chip, extra = false): Placement[] {
  const { 赤, 黄 } = b.settings.books;
  const prev = p.pot.at(-1);
  const v = value(chip);
  let bonus = 0;
  if (!extra && color(chip) === "赤") {
    if (赤 === 1) bonus = count(p, "橙") >= 3 ? 2 : count(p, "橙") ? 1 : 0;
    if (赤 === 3 && prev && color(prev.chip) === "白") bonus = value(prev.chip);
  }
  if (!extra && color(chip) === "黄" && 黄 === 4 && count(p, "黄") < 3) bonus = count(p, "黄") + 1;
  if (chip === "白1" && 赤 === 4 && count(p, "赤")) bonus = 1;
  const festival = chip === "橙1" && b.card === 23 ? 1 : 0;
  const options: Placement[] = [];
  for (const add of bonus ? [0, bonus] : [0]) {
    for (const twice of p.double ? [false, true] : [false]) {
      const steps = v * (twice ? 2 : 1) + add + festival;
      const pos = Math.min(52, end(p) + steps);
      if (options.some((item) => item.pos === pos)) continue;
      const effects = [
        twice ? "黄×2" : "",
        add ? `${color(chip) === "黄" ? "黄" : "赤"}＋${add}` : "",
        festival ? "祭り＋1" : "",
      ];
      options.push({ chip, steps, pos, bonus: effects.filter(Boolean).join("・") });
    }
  }
  return options.sort((a, b) => a.pos - b.pos);
}

export function redPlan(p: Seat, order: RedOrder): Placement[] | null {
  if (order.double && (!p.double || !order.indices.length)) return null;
  if (new Set(order.indices).size !== order.indices.length) return null;
  let pos = end(p);
  const plan: Placement[] = [];
  for (const index of order.indices) {
    const chip = p.red[index];
    if (!chip || pos >= 52) return null;
    const double = plan.length === 0 && order.double;
    if (double && pos + value(chip) >= 52) return null;
    const steps = value(chip) * (double ? 2 : 1);
    pos = Math.min(52, pos + steps);
    plan.push({ chip, pos, steps, bonus: double ? "保留・黄×2" : "保留" });
  }
  return plan;
}

export function ordered<T>(seats: T[], first: number) {
  return [...seats.slice(first), ...seats.slice(0, first)];
}
/** 緑の本3で後から移動しても、Aの判定位置と対象者は変えない。 */
export function diceSeats(seats: Seat[], first: number) {
  const safe = ordered(seats, first).filter((p) => p.dicePos && p.stopped !== "バースト");
  const best = Math.max(...safe.map((p) => p.dicePos));
  return safe.filter((p) => p.dicePos === best);
}
export function rankings(seats: Seat[]) {
  const sorted = [...seats].sort((a, b) => b.score - a.score || end(b) - end(a));
  return sorted.map((p) => ({
    seat: p,
    rank: 1 + sorted.findIndex((other) => other.score === p.score && end(other) === end(p)),
  }));
}
export function bookLabel(settings: Settings) {
  const editions = new Set(Object.values(settings.books));
  return editions.size === 1 ? `セット${settings.books.緑}` : "組み合わせ";
}
