import { inStock } from "./public.js";
import { chipName, color, tubeRewards, unlock, type Chip } from "./table.js";
import type { Option, Random, Seat, State } from "./types.js";

export function log(s: State, p: Seat, message: string) {
  s.board.events.push([s.board.round, s.board.phase, p.index, message]);
}
export function points(s: State, p: Seat, n: number, source: string) {
  p.score += n;
  log(s, p, `${source}　勝利点＋${n}`);
}
export function gems(s: State, p: Seat, n: number, source: string) {
  const received = Math.min(s.board.rubies, n);
  p.rubies += received;
  s.board.rubies -= received;
  log(s, p, `${source}　ルビー${received < 0 ? "−" : "＋"}${Math.abs(received)}${received < n ? "（在庫不足）" : ""}`);
  return received;
}
export function gain(s: State, p: Seat, chip: Chip, source: string) {
  if (!inStock(s.board, chip)) {
    log(s, p, `${source}　${chipName(chip)}（${unlock(color(chip)) > s.board.round ? "未解禁" : "在庫なし"}）`);
    return;
  }
  s.board.stock[chip]--;
  s.hidden[p.index].bag.push(chip);
  log(s, p, `${source}　${chipName(chip)}を獲得`);
}
export function take(bag: Chip[], random: Random): Chip {
  return bag.splice(Math.floor(random() * bag.length), 1)[0];
}
export function sample(s: State, p: Seat, n: number, random: Random) {
  const h = s.hidden[p.index];
  h.candidates = Array.from({ length: Math.min(n, h.bag.length) }, () => take(h.bag, random));
}
export function returnSample(s: State, p: Seat, selected: number) {
  const h = s.hidden[p.index];
  const chip = h.candidates[selected];
  h.bag.push(...h.candidates.filter((_, i) => i !== selected));
  h.candidates = [];
  return chip;
}

export function canAdvance(s: State, p: Seat) {
  return p.drop < 52 || (s.board.settings.tubes && p.tube < 12);
}
export function advanceDrop(s: State, p: Seat, tube: boolean) {
  if (!tube) {
    p.drop++;
    log(s, p, `鍋の雫を #${p.drop} へ`);
    return;
  }
  const reward = tubeRewards[++p.tube];
  const source = `試験管${p.tube}へ`;
  if (typeof reward === "number") points(s, p, reward, source);
  else if (reward === "ルビー") gems(s, p, 1, source);
  else gain(s, p, reward, source);
}
export function queueDrops(s: State, p: Seat, count: number, optional: boolean) {
  if (count > 0) s.queue.unshift({ seat: p.index, kind: "drop", count, optional });
}
export function chipOption(s: State, chip: Chip): Option {
  return { key: chip, label: chipName(chip), chip, detail: `残${s.board.stock[chip]}` };
}
export const pass = { key: "pass", label: "使わない" };
export const use = { key: "use", label: "効果を使う" };
