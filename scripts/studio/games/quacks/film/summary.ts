import { q } from "../game.js";
import { type Ink, ease, clamp } from "./ink.js";
import { ink, fire, jade, seatColor, sub } from "./art.js";
import { values } from "./script.js";

// 比べるのは一度に一つ。名前と席の左右はそろえたまま。
const x = (i: number) => 960 + (i - 1.5) * 414;
function players(d: Ink, large = false) {
  for (let i = 0; i < 4; i++) {
    if (large) {
      d.icon("coin" + i, x(i), 392, 246);
      d.txt(d.name(i), x(i), 560, 59, seatColor[i], 310, "Heavy");
    } else d.person(i, x(i) - 89, 343, 137);
  }
}
export function ledger(d: Ink, step?: "D" | "E" | "F") {
  const r = d.p.stats[d.c.round - 1];
  d.heading(step ? d.c.title : r.round === 9 ? "最終順位" : "ここまでの勝利点");
  players(d, true);
  const score = r.players.map((p) => p.score - (step === "D" ? p.e + p.f : step === "E" ? p.f : 0));
  for (let i = 0; i < 4; i++) {
    const rank = score.filter((n) => n > score[i]).length + 1;
    const place = r.round === 9 && (!step || step === "F") ? r.players[i].rank : rank;
    const leader = place === 1;
    d.txt(score[i] + "点", x(i), 700, 95, leader ? jade : ink, 258, "Heavy");
    if (!step || step === "F") d.txt(place + "位", x(i), 800, 49, leader ? jade : sub, 236);
  }
}
export function bags(d: Ink) {
  const r = d.p.stats[d.c.round - 1],
    last = r.round === 9;
  const pools = r.players.map(({ bag }) => bag.filter((k) => q.color(k) !== "白"));
  const counts = r.players.map((p, i) => p.bag.length - pools[i].length);
  const shared = counts.every((n) => n === counts[0]);
  d.heading(
    (last ? "袋で最多の色つきチップ" : "今回の買い物") + (shared ? "　／　白は全員" + counts[0] + "枚" : ""),
    ink,
    72,
  );
  players(d);
  r.players.forEach((p, i) => {
    const ix = x(i);
    if (last) {
      const chip = [...new Set(pools[i])].sort(
        (a, b) => pools[i].filter((k) => k === b).length - pools[i].filter((k) => k === a).length,
      )[0];
      if (chip) {
        d.icon(chip, ix - 53, 547, 146);
        d.txt("×" + pools[i].filter((k) => k === chip).length, ix + 84, 548, 56, ink, 115);
      }
    } else if (!p.order.length) d.txt("購入なし", ix, 547, 51, sub, 340);
    else p.order.forEach((key, j) => d.icon(key, ix + (j - (p.order.length - 1) / 2) * 152, 547, 155));
    d.txt("色つき" + pools[i].length + "枚", ix, 716, 56, ink, 355);
    if (!shared) d.txt("白" + counts[i] + "枚", ix, 790, 39, sub);
  });
}
export function compare(d: Ink) {
  const { c } = d,
    seq = values(c),
    show = c.show ?? "tail";
  d.heading();
  players(d);
  d.live.push((j) => {
    const interval = (c.lead + c.amplitude.length * 0.91) / seq.length,
      n = Math.min(seq.length - 1, Math.floor(j / interval));
    const s = d.p.m.positions[seq[n]],
      time = j - n * interval;
    const candidates = s.seats.filter((p) => p.stopped !== "バースト");
    const best = Math.max(...candidates.map(q.end));
    for (const p of s.seats) {
      const i = p.index,
        xx = x(i),
        hot = p.stopped === "バースト";
      if (show === "sign") {
        const drawn = p.held ?? p.pot.at(-1)?.chip;
        if (drawn) d.icon(drawn, xx, 575, 223 * (0.73 + 0.27 * ease(time / 10)));
      } else if (show === "fate")
        d.txt(hot ? "バースト" : (p.stopped ?? "続行"), xx, 558, 64, hot ? fire : jade, 384, "Display");
      else {
        const where =
          show === "origin"
            ? p.origin + "番"
            : show === "points"
              ? p.score + "点"
              : show === "white"
                ? "白 " + p.white
                : show === "judge"
                  ? q.result(p).pos + "番"
                  : q.end(p) + "番";
        const die = show === "judge" && q.end(p) === best && !hot;
        d.txt(where, xx, 563, 90, hot ? fire : die ? jade : ink, 360, "Heavy");
        if (hot) d.txt("バースト", xx, 711, 51, fire, 333);
        else if (die) d.icon("die", xx, 720, 124);
      }
    }
    if (c.sequence) {
      const k = s.board.signal - (s.board.phase === "signal" ? 1 : 0);
      d.txt("合図 " + k + "回目", 960, 795, 49, jade, 860);
    }
  });
}
export function total(d: Ink) {
  const step = d.c.step;
  if (!step || !["D", "E", "F"].includes(step)) throw Error("最終換算の段階が不正です");
  ledger(d, step as "D" | "E" | "F");
}
export function race(d: Ink) {
  const r = d.c.round,
    rows = d.p.stats.slice(0, r);
  d.heading();
  const max = Math.max(1, ...rows.flatMap((u) => u.players.map((p) => p.score)));
  const x = (k: number) => 204 + k * (1236 / r),
    y = (v: number) => 734 - (438 * v) / max;
  const last = rows.at(-1)!;
  const pos = last.players.map((p, i) => ({ i, h: y(p.score) })).sort((a, b) => a.h - b.h);
  for (let j = 1; j < 4; j++) pos[j].h = Math.max(pos[j].h, pos[j - 1].h + 97);
  const off = Math.max(0, pos[3].h - 727);
  for (let j = 0; j <= r; j++) d.txt(j ? j + "回" : "開始", x(j), 798, 37, sub, 116);
  d.rule(x(0), 749, x(r), 749, "#93a99d", 3);
  d.live.push((frame) => {
    const t = ease(frame / 47);
    for (let i = 0; i < 4; i++) {
      const values = [0, ...rows.map((k) => k.players[i].score)],
        col = seatColor[i];
      for (let k = 1; k <= r; k++) {
        const f = clamp(r * t - k + 1);
        if (!f) continue;
        const ax = x(k - 1),
          ay = y(values[k - 1]),
          bx = ax + (x(k) - ax) * f,
          by = ay + (y(values[k]) - ay) * f;
        d.rule(ax, ay, bx, by, col, 8);
        d.dot(bx, by, 12, col);
      }
      if (t === 1) {
        const dest = pos.find((k) => k.i === i)!.h - off;
        d.rule(x(r) + 15, y(values[r]), 1514, dest, col, 3);
        d.txt(d.name(i) + " " + values[r] + "点", 1672, dest, 48, col, 283);
      }
    }
  });
}
export function review(d: Ink) {
  const i = d.c.seat!,
    p = d.p.stats[8].players[i];
  d.icon("coin" + i, 457, 431, 505);
  d.txt(p.rank + "位　" + d.name(i) + "　" + p.score + "点", 1229, 328, 76, seatColor[i], 982, "Display");
  d.row(d.c.title, 1229, 555, 998, 64, ink, 88);
}
