import { hellapagosCards } from "../../../../../packages/shared/src/games/hellapagos/cards.js";
import type { HellapagosBoard } from "../../../../../packages/shared/src/games/hellapagos/types.js";
import type { Replay } from "../replay.js";
import { cream, dark, ease, gold, ink, mint, pop, type Paint } from "./paint.js";
import { actor, ballDelay, fallTime, ja, palette, type Shot } from "./script.js";

type Result = NonNullable<HellapagosBoard["actionResult"]>;

export function drawing(replay: Replay, event: number) {
  const e = replay.timeline[event];
  const r = replay.positions[e.position].state.board.actionResult;
  if (!r?.balls.length || e.move?.type !== "act" || e.move.action !== r.action ||
    e.id !== replay.ids[r.actor] || (r.action !== "chop" && r.action !== "fish"))
    throw Error("引いた玉の記録がありません " + event);
  return r;
}
export const landed = (r: Result) => fallTime + .25 + (r.balls.length - 1) * ballDelay;

// 自由落下後に2回だけ小さく弾ませる。色、数字、個数は行動結果から取る。
function drop(t: number) {
  const until = fallTime, distance = 295, g = 2 * distance / until ** 2;
  if (t <= until) return distance - g * Math.max(0, t) ** 2 / 2;
  let v = g * until * .35;
  t -= until;
  for (let i = 0; i < 2; i++) {
    const flight = 2 * v / g;
    if (t <= flight) return t * (v - t * g / 2);
    t -= flight;
    v *= .35;
  }
  return 0;
}

export function drawBag(d: Paint, id: string, r: Result, t: number) {
  const fish = r.action === "fish", black = r.balls.includes(3);
  const n = r.balls.length, step = Math.min(226, 1000 / n);
  const x = 1220;
  const look = palette[actor(id)];
  d.ribbon(695, 210, 1050, 107, look.color);
  d.text(look.ja + (fish ? " の釣り" : "　追加 " + n + " 本の伐採"), x, 264, 57, ink, "center", "Display", 939);
  d.group(() => {
    d.g.beginPath(); d.g.rect(655, 322, 1148, 297); d.g.clip();
    for (const [i, value] of r.balls.entries()) {
      const local = t - ballDelay * i;
      if (local < 0) continue;
      const h = drop(local), cx = x + (i - (n - 1) / 2) * step;
      const cy = 478 - h, color = value === 3 ? "#121628" : "#fff2d9";
      const g = d.g;
      const shadow = g.createRadialGradient(cx, 560, 0, cx, 560, 91);
      shadow.addColorStop(0, "#000b19cc"); shadow.addColorStop(1, "#000b1900");
      d.group(() => {
        g.translate(0, 560); g.scale(1, .24); g.translate(0, -560);
        g.globalAlpha = 1 - h / 350;
        g.fillStyle = shadow; g.fillRect(cx - 100, 455, 200, 220);
      });
      const grad = g.createRadialGradient(cx - 32, cy - 43, 0, cx, cy, 89);
      grad.addColorStop(0, value === 3 ? "#687280" : "#fffefa");
      grad.addColorStop(.48, color);
      grad.addColorStop(1, value === 3 ? "#07091c" : "#aa8861");
      d.circle(cx, cy, 83, color, value === 3 ? "#ffaf76" : cream, 5);
      g.fillStyle = grad; g.fill();
      d.circle(cx - 37, cy - 46, 13, "#ffffff6e");
      d.text(fish ? value : value === 3 ? "黒" : "白", cx, cy + 3, fish ? 104 : 70,
        value === 3 ? cream : ink, "center", fish ? "Digits" : "Heavy");
    }
  });
  if (t < landed(r)) return;
  const outcome = fish ? "食料　＋" + r.gain : black ? "黒玉！　毒ヘビだ" : "木材　＋" + r.gain;
  d.text(outcome, x, 667, 73 + 11 * pop((t - landed(r)) / .34),
    black && !fish ? "#ff9780" : gold, "center", "Display", 1101, 14, dark);
}

export function playedCard(replay: Replay, event: number) {
  const e = replay.timeline[event], m = e.move;
  if (!e.id || !e.position || m?.type !== "use" || m.mode === "reserve" || m.mode === "cancel")
    throw Error("使用した札の記録がありません " + event);
  const card = replay.positions[e.position - 1].state.hands[replay.ids.indexOf(e.id)].find(c => c.key === m.key);
  if (!card) throw Error("使用前の手札にありません " + event);
  return { kind: card.kind, mode: m.mode, id: e.id, ...hellapagosCards[card.kind] };
}

export function drawCard(d: Paint, replay: Replay, c: Shot, t: number) {
  const card = playedCard(replay, c.event);
  const color = palette[actor(card.id)].color;
  const x = 815, y = 458 + 126 * (1 - pop(t / .55));
  d.group(() => {
    d.g.translate(x, y);
    d.g.rotate(-.06 + .18 * (1 - ease(t / .55)));
    d.rect(-171, -220, 342, 440, "#011329b8", 26);
    d.rect(-183, -230, 342, 440, cream, 26, gold, 7);
    d.rect(-166, -214, 308, 408, "transparent", 18, "#af8249", 3);
    d.item(card.kind, -12, -4, 296);
    d.star(-135, -184, 18, "#af8249");
    d.star(110, 162, 18, "#af8249");
  });
  const what = card.mode === "equip" ? "が装備" : card.mode === "offerVenom" ? "が申し出" : "が使用";
  d.ribbon(1074, 244, 704, 82, color);
  d.text(ja(card.id) + what, 1426, 285, 47, dark, "center", "Heavy", 640);
  d.text(card.kind === "venom" ? "解毒剤" : card.name, 1426, 443, 86, cream, "center", "Display", 798, 10);
  d.text(c.detail ?? card.hint, 1426, 594, 59, gold, "center", "Heavy", 786, 10);
  if (c.title) d.text(c.title, 1426, 694, 42, mint, "center", "Heavy", 788, 6);
}
