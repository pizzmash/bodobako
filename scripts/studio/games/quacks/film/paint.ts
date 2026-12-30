import { playfield, duet } from "./playfield.js";
import { scoreBoard } from "./scoreboard.js";
import { catalog } from "./catalog.js";
import { pot, shop } from "./table.js";
import { ledger, bags, total, compare, race, review } from "./summary.js";
import { q } from "../game.js";
import { cream, ease, clamp, type Ink } from "./ink.js";
import { fire, ink, jade, seatColor, sub } from "./art.js";
import type { Figure } from "./script.js";
import { credits } from "./speech.js";

export function arrow(d: Ink, x: number, y: number, w: number, color = jade) {
  const half = w / 2;
  d.rule(x - half, y, x + half, y, color, 14);
  d.rule(x + half, y, x + half - w * 0.28, y - w * 0.24, color, 14);
  d.rule(x + half, y, x + half - w * 0.28, y + w * 0.24, color, 14);
}
function title(d: Ink) {
  d.txt("4人のAIと学ぶ", 640, 294, 66, jade, 920, "Heavy");
  d.txt("クアックサルバー", 640, 453, 127, ink, 1070, "Display");
  d.txt("基本面　・　薬剤セット1", 640, 615, 48, sub, 930);
  if (d.c.view === "table") {
    d.fit(d.image({ at: d.c.at, seat: d.c.seat! }), 1213, 139, 663, 631);
    return;
  }
  d.live.push((j) => {
    d.icon("brew", 1500, 449 + Math.sin(j / 22) * 6, 583);
    const s = Math.sin(j / 12);
    d.star(1779, 312, 28 + 6 * s, "#ffa720");
    d.star(1301, 200, 21 - 6 * s, "#ff9b2b");
  });
}
function cast(d: Ink) {
  const i = d.c.seat ?? 0;
  const art = d.p.edit.cast[d.p.m.table.ids[i]].icon ?? "bag";
  d.txt(d.name(i), 1154, 354, 147, seatColor[i], 718, "Display");
  d.txt(d.c.title, 1154, 562, 69, ink, 858, "Heavy");
  d.live.push((j) => {
    const t = ease(j / 12);
    d.icon("coin" + i, 485, 430 + 22 * (1 - t), 577);
    d.icon(art, 1598, 344, 166 + 6 * Math.sin(j / 15));
  });
}
function rounds(d: Ink) {
  d.heading();
  d.live.push((j) => {
    d.icon("brew", 960, 461, 425);
    const n = clamp((j - d.c.lead - d.c.amplitude.length * 0.43) / (d.c.amplitude.length * 0.43)) * 9;
    for (let i = 0; i < 9; i++) {
      const scale = ease((n - i) * 1.3);
      const x = 960 + (i - 4) * 120;
      d.dot(x, 743, 40 + scale * 3, scale > 0.1 ? jade : "#f1e8d4");
      d.txt(i + 1, x, 739, 56, scale > 0.1 ? cream : "#766d5d", 65, "Digits");
    }
  });
}
// 教えたい一つの関係だけを図にする。情報は話す順に加え、セリフが済むまで残す。
export function diagram(d: Ink, items: Figure[] = d.c.figures ?? [], title = d.c.title) {
  const c = d.c;
  const color = c.tone === "danger" ? fire : c.tone === "safe" ? jade : ink;
  const count = items.length;
  if (!count) {
    d.row(title, 960, 430, 1550, 110, ink, 150, "Display");
    return;
  }
  const hasLabel = items.some((f) => f.label);
  const pitch = [0, 0, 770, 585, 438][count];
  const side = [0, hasLabel ? 418 : 468, 345, 287, 232][count];
  const mid = hasLabel ? 477 : 527;
  const x = (i: number) => 960 + (i - (count - 1) / 2) * pitch;
  const delayed = !!c.tone && (c.reveal?.at(-1) ?? 0) > 0.25;
  const headlineY = 181;
  if (!delayed) d.heading(title, color);
  d.live.push((j) => {
    const t = (j - c.lead) / c.amplitude.length;
    if (delayed) {
      const f = ease((j - (c.lead + c.amplitude.length * c.reveal!.at(-1)!) + 2) / 9);
      if (f > 0)
        d.use(() => {
          d.g.globalAlpha = f;
          d.heading(title, color, 83, headlineY + 9 * (1 - f));
        });
      if (f < 1 && c.tone)
        d.use(() => {
          d.g.globalAlpha = 1 - f;
          d.heading("次の白は？", ink, 83, headlineY - 9 * f);
        });
    }
    items.forEach(({ art, label, join }, i) => {
      const delay = c.reveal?.[i] ?? 0;
      const f = delay ? ease(((t - delay) * c.amplitude.length) / 11) : 1;
      if (f <= 0) return;
      const cx = x(i),
        y = mid + 25 * (1 - f),
        size = side * (0.78 + 0.22 * f);
      d.use(() => {
        d.g.globalAlpha = f;
        if (join && i) {
          const xx = x(i) - pitch / 2;
          if (join === "→") arrow(d, xx, mid, pitch * 0.2);
          else d.txt(join, xx, mid, join === "か" || join === "と" ? 86 : 95, sub, 140, "Heavy");
        }
        const unsafe =
          c.risk && q.isChip(art) && q.color(art) === "白" && d.player.white + q.value(art) > d.player.limit;
        const accent = unsafe ? fire : c.tone && (!delayed || i === count - 1) ? color : ink;
        if (/^[+−]?\d+$/.test(art))
          d.txt(art, cx, y, Math.min(size * 1.15, 354), accent, Math.max(300, pitch * 0.69), "Digits");
        else d.icon(art, cx, y - (count === 1 ? 4 : 0), size);
        if (label) d.txt(label, cx, 743, 65, accent, count === 1 ? 1420 : pitch * 0.98, "Heavy");
      });
    });
  });
}
// 袋に入るまでチップの上端を見出しの下に保つ。最後に口の中に消す。
export function bagFlight(t: number) {
  const f = clamp(t);
  const sweep = f * f * (3 - 2 * f);
  return {
    x: 578 + 383 * sweep,
    y: 520 - 98 * Math.sin(f * Math.PI) - 117 * sweep + 40 * clamp((f - 0.8) * 5),
    side: 280 * (1 - sweep * 0.57),
    alpha: 1 - ease((f - 0.81) / 0.19),
    sweep,
  };
}
function into(d: Ink) {
  d.heading();
  d.live.push((j) => {
    const f = clamp((j - d.c.lead - d.c.amplitude.length * 0.3) / (0.351 * d.c.amplitude.length));
    const { x, y, side, alpha, sweep } = bagFlight(f);
    d.icon("bag", 1220 - 260 * sweep, 510, 437);
    if (alpha > 0)
      d.use(() => {
        d.g.globalAlpha = alpha;
        d.icon(d.c.figures![0].art, x, y, side);
      });
    if (sweep === 1)
      d.use(() => {
        d.g.globalAlpha = ease((j - d.c.lead - d.c.amplitude.length * 0.65) / 11);
        d.txt("次の袋", 960, 789, 57, jade);
      });
    d.use(() => {
      d.g.globalAlpha = 1 - sweep;
      d.txt("買った材料", 580, 743, 57, ink, 570);
    });
    d.use(() => {
      d.g.globalAlpha = 1 - ease(f * 2.25);
      arrow(d, 887, 508, 137);
    });
  });
}
function demo(d: Ink) {
  const n = d.c.view === "demo" ? 2 : 4;
  d.heading();
  const part = 246,
    first = 960 - 2 * part;
  d.live.push((j) => {
    const t = clamp(((j - d.c.lead) / d.c.amplitude.length - (n === 2 ? 0.49 : 0.26)) / (n === 2 ? 0.39 : 0.53)) * n;
    for (let i = 0; i < 5; i++) {
      const x = first + i * part;
      d.dot(x, 541, 97, i <= t ? "#c1eadd" : "#eee5d0", i <= t ? "#43846e" : "#d1c7b1", 5);
      if (i === 0) d.icon("drop", x, 541, 112);
      if (i > 0 && i <= Math.round(t)) d.txt(i + "歩", x, 713, 51, jade);
    }
    const x = first + t * part,
      y = 541 - 92 * Math.sin((t % 1) * Math.PI) - 145 * (1 - ease(t * 2));
    d.icon(n === 2 ? "白2" : "緑4", x, y, 188);
  });
}

function bag(d: Ink) {
  const list = q.startBag,
    subset = d.c.key;
  d.heading();
  const chips = list.filter((k) =>
    subset === "white" ? q.color(k) === "白" : subset === "colors" ? q.color(k) !== "白" : true,
  );
  const spacing = subset === "white" ? 213 : subset === "colors" ? 512 : 171;
  d.live.push((j) => {
    chips.forEach((k, i) => {
      const cx = 960 + (i - (chips.length - 1) / 2) * spacing;
      const active =
        subset === "white" &&
        j > d.c.lead &&
        q.value(k) ===
          (j - d.c.lead < d.c.amplitude.length * 0.47 ? 1 : j - d.c.lead < d.c.amplitude.length * 0.7 ? 2 : 3);
      const y = 500 - (active ? 24 : 0);
      const size = subset === "colors" ? 305 : subset === "white" ? 198 : 158;
      d.icon(k, cx, y, size);
      if (subset === "colors") d.txt(q.colorName(q.color(k)), cx, 742, 63, ink, 430);
    });
  });
}
function end(d: Ink) {
  const lines = credits(d.p);
  d.txt("クアックサルバー", 561, 319, 86, ink, 840, "Display");
  for (let i = 0; i < 4; i++) d.icon("coin" + i, 280 + 185 * i, 547, 170);
  d.txt(lines[1], 1429, 197, 45, jade, 818);
  lines.slice(2, 7).forEach((t, i) => d.txt(t, 1429, 300 + i * 70, 41, ink, 803));
  lines
    .slice(7, -2)
    .filter((t) => !t.includes("http"))
    .forEach((t, i) => d.txt(t, 1429, 712 + i * 60, 34, sub, 830));
}
export function paint(d: Ink) {
  d.header();
  const c = d.c;
  if (c.scene === "title") title(d);
  else if (c.scene === "cast") cast(d);
  else if (c.scene === "credits") end(d);
  else if (c.view === "table") playfield(d);
  else if (c.view === "duet") duet(d);
  else if (c.view === "openBoard" || c.view === "rewards" || c.view === "tails") scoreBoard(d);
  else if (c.view === "market" || c.view === "order") catalog(d);
  else if (c.view === "demo" || c.view === "demo4") demo(d);
  else if (c.view === "into") into(d);
  else if (c.view === "rounds") rounds(d);
  else if (c.figures) diagram(d);
  else if (c.scene === "pot") pot(d);
  else if (c.scene === "bag") bag(d);
  else if (c.scene === "ledger" || c.scene === "result") ledger(d);
  else if (c.scene === "bags") bags(d);
  else if (c.scene === "total") total(d);
  else if (c.scene === "compare") compare(d);
  else if (c.scene === "shop") shop(d);
  else if (c.scene === "race") race(d);
  else if (c.scene === "review") review(d);
  else diagram(d);
  return d.finish();
}
