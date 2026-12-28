import { quacks as q, type GamePlayerView } from "@bodobako/shared";

export type View = GamePlayerView<"quacks">;
export type Name = (seat: q.Seat) => string;
export type Topic =
  | { page: "guide" | "books" | "fortune" | "score" | "white" | "rubies" | "detail" | "history" }
  | { page: "book"; color: q.Color }
  | { page: "pot"; seat: number; round?: number };
export type Open = (topic: Topic) => void;
export const stages = ["A ダイス", "B 黒・緑・紫", "C ルビー", "D 勝利点", "E 購入", "F ルビー使用"];
export function stage(phase: q.Phase) {
  if (phase === "finished") return 6;
  return ["dice", "black green purple", "marks rights", "points", "buy", "rubies endCard"].findIndex((s) =>
    s.split(" ").includes(phase),
  );
}
export function phaseLabel(b: q.Board) {
  return b.phase === "signal" || b.phase === "resolve" ? `${q.phases[b.phase]} ${b.signal}` : q.phases[b.phase];
}
export function status(p: q.Seat, b: q.Board) {
  if (b.phase === "setup") return p.active ? "設定中" : "待機";
  if (b.phase === "finished") return "終了";
  if (p.committed) return "選択済み";
  if (stage(b.phase) >= 0 && p.active) return "選択中";
  if (p.stopped) return p.stopped === "ストップ" ? "停止" : p.stopped;
  if (p.checking || p.held) return "選択中";
  if (b.phase === "brew" || b.phase === "signal") return "調合中";
  return p.active ? "選択中" : "待機";
}

export { book, fortunes } from "./catalog";

export function bookTitle(c: q.Color, editions: q.Books) {
  return c === "黒" || c === "白" || c === "橙" ? q.colorName(c) : c + "の本" + editions[c];
}

export function fortuneState(b: q.Board) {
  if (b.phase === "finished") return "解決済";
  const during = ["brew", "signal", "resolve"].includes(b.phase);
  if ([11, 19, 21, 23].includes(b.card)) return during ? "適用中" : "解決済";
  if (b.card < 15) return ["fortune", "compare", "rats"].includes(b.phase) ? "適用中" : "解決済";
  if (b.card === 18 || b.card === 22) return during ? "この後" : b.phase === "after" ? "適用中" : "解決済";
  const at = b.card === 20 ? 0 : b.card === 16 || b.card === 17 ? 2 : 5;
  const current = stage(b.phase);
  if (current < at) return "この後";
  return current === at && ["endCard", "dice"].includes(b.phase) ? "適用中" : "解決済";
}
