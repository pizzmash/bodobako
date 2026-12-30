import { q } from "../game.js";
import { ink, jade, fire, sub } from "./art.js";
import { clamp, ease, gold, type Ink } from "./ink.js";
import { known, values } from "./script.js";

function focus(d: Ink) {
  const { at, seat, mark, view, show } = d.c,
    p = d.player;
  const pos =
    mark === "judge" ? q.result(p).pos : mark === "origin" ? p.origin : typeof mark === "number" ? mark : q.end(p);
  const [x, y] = d.centers[pos],
    img = d.image({ at, seat: seat! });
  // 原寸の鍋から注目するマスの周りだけを切り出す。番号・判定印は実際の描画を使う。
  const cut = (cx: number, cy: number, scale: number, w: number, h: number, sx = x, sy = y) => {
    d.mask(cx - w / 2, cy - h / 2, w, h, Math.min(w, h) * 0.22, () => {
      d.g.drawImage(img, cx - sx * scale, cy - sy * scale, 1500 * scale, 1380 * scale);
    });
  };
  d.heading();
  if (view === "spiral") {
    // 数字の読み方の前に、渦巻きの道がどこから始まるかだけを示す。
    const cx = 960,
      cy = 535,
      k = 0.532,
      point = ([ax, ay]: number[]) => [cx + (ax - 750) * k, cy + (ay - 550) * k];
    d.use(() => {
      d.g.beginPath();
      d.g.ellipse(cx, cy, 355, 286, 0, 0, 2 * Math.PI);
      d.g.clip();
      d.g.drawImage(img, cx - 750 * k, cy - 550 * k, 1500 * k, 1380 * k);
      d.box(cx - 378, cy - 292, 756, 588, "#06292cc1", 0);
    });
    d.live.push((j) => {
      const stop = 52 * clamp((j - d.c.lead) / (d.c.amplitude.length * 0.83));
      let [xx, yy] = point(d.centers[0]);
      for (let i = 1; i <= Math.ceil(stop); i++) {
        const [ax, ay] = point(d.centers[i - 1]),
          [bx, by] = point(d.centers[i]);
        const t = clamp(stop - i + 1);
        xx = ax + (bx - ax) * t;
        yy = ay + (by - ay) * t;
        d.rule(ax, ay, xx, yy, gold, 8);
      }
      d.dot(xx, yy, 14, "#fffbdd", ink, 3);
      d.icon("drop" + seat, cx - 13, cy, 56);
    });
    return;
  }
  if (view === "spot") {
    const spot = q.track[pos];
    const magnify = pos === 53 ? 3.35 : 3.73;
    const ax = 634,
      ay = 522,
      r = 264;
    d.mask(ax - r, ay - r, r * 2, r * 2, r, () => cut(ax, ay, magnify, 600, 600));
    d.dot(ax, ay, r, "transparent", ink, 10);
    const atPoint = show === "points",
      ruby = show === "sign";
    if (ruby && !spot.ruby) throw Error("ルビー印のないマスです");
    const col = ruby ? fire : atPoint ? "#925506" : jade;
    const name = ruby ? "ルビー1個" : atPoint ? spot.vp + "点" : "予算" + spot.coins;
    const key = ruby ? "gem" : atPoint ? "star" : "wallet";
    const px = ax + magnify * (ruby ? 42 : atPoint && pos !== 53 ? -21 : 0);
    const py = ay + magnify * (ruby ? -12 : atPoint ? (pos === 53 ? 24 : 14) : -19);
    const rw = magnify * (ruby ? 16 : atPoint ? 25 : pos === 53 ? 37 : 27),
      rh = magnify * (ruby ? 16 : atPoint ? 20 : 21);
    d.icon(key, 1328, 456, 249);
    d.txt(name, 1328, 699, 88, col, 664, "Display");
    d.live.push((j) => {
      const size = 1 + 0.06 * Math.sin(j / 12);
      for (const [edge, l] of [
        [ink, 17],
        [gold, 9],
      ] as const)
        d.box(px - rw * size, py - rh * size, rw * 2 * size, rh * 2 * size, "transparent", 24, edge, l);
      d.rule(px + rw * size + 10, py, 1051, py, ink, 6);
      d.rule(1019, py - 21, 1051, py, ink, 6);
      d.rule(1019, py + 21, 1051, py, ink, 6);
    });
    return;
  }
  const secondary = mark === "judge" ? q.end(p) : pos === p.origin + 1 ? p.origin : undefined;
  const [a, b] = d.centers[secondary ?? pos];
  const cx = 960,
    cy = 533,
    w = 1080,
    h = 582;
  const scale = secondary === undefined ? 2.55 : Math.min(2.45, 508 / (Math.abs(b - y) + 127));
  const sx = (x + a) / 2,
    sy = (y + b) / 2;
  const px = cx + (x - sx) * scale,
    py = cy + (y - sy) * scale;
  cut(cx, cy, scale, w, h, sx, sy);
  d.mask(cx - w / 2, cy - h / 2, w, h, h * 0.22, () => {
    d.box(cx - w / 2, cy - h / 2, w, h, "#092f32d1", 0);
    for (const z of [secondary, pos]) {
      if (z === undefined) continue;
      const [u, v] = d.centers[z];
      const rx = cx + (u - sx) * scale,
        ry = cy + (v - sy) * scale,
        r = scale * (z === pos ? 56 : 53);
      d.mask(rx - r, ry - r, r * 2, r * 2, r, () => cut(cx, cy, scale, w, h, sx, sy));
    }
  });
  d.live.push((j) => {
    const r = (56 + 1.5 * Math.sin(j / 12)) * scale;
    d.dot(px, py, r, "transparent", ink, 16);
    d.dot(px, py, r, "transparent", gold, 8);
  });
}

// 道を一列にしたときも空きマスを飛ばさず、チップの位置はその手の確定記録を使う。
function walk(d: Ink) {
  const c = d.c,
    seq = values(c),
    t0 = d.p.m.positions[seq[0]].seats[c.seat!],
    p = d.player;
  const first = t0.pot.at(-2)?.pos ?? t0.origin,
    last = q.end(p);
  const start = Math.min(first, Math.max(0, last - 7)),
    distance = last - start;
  d.heading();
  const step = Math.min(215, 1560 / Math.max(7, distance)),
    x = (pos: number) => 960 + (pos - start - Math.max(7, distance) / 2) * step;
  const cy = 505,
    radius = step * 0.425;
  const stop = start + Math.max(7, distance);
  for (let pos = start; pos <= stop; pos++) {
    if (pos > 52) break;
    d.dot(x(pos), cy, radius, "#f0e5d0", "#c9c0ae", 5);
  }
  d.live.push((j) => {
    const segment = (c.amplitude.length * 0.96 + c.lead) / seq.length;
    const idx = Math.min(seq.length - 1, Math.floor(j / segment));
    const s = d.p.m.positions[seq[idx]].seats[c.seat!],
      previous = s.pot.at(-2)?.pos ?? s.origin;
    const t = clamp((j - idx * segment - segment * 0.19) / (segment * 0.47));
    const end = q.end(s),
      hops = end - previous;
    if (s.origin >= start) d.icon("drop", x(s.origin), cy, step * 0.64);
    for (const chip of s.pot.slice(0, -1)) {
      if (chip.pos < start) continue;
      d.icon(chip.chip, x(chip.pos), cy, step * 0.85);
    }
    const newest = s.pot.at(-1);
    if (!newest) return;
    const progress = t * hops;
    for (let k = 1; k <= Math.round(progress); k++) {
      d.dot(x(previous + k), cy, radius, "#caecdd", "#298365", 5);
      d.txt(k + "歩", x(previous + k), cy + 164, 52, jade, step * 0.95);
    }
    const y = cy - 77 * Math.sin(Math.PI * (progress % 1)) - 162 * (1 - ease(t * 3.4));
    d.icon(newest.chip, x(previous + progress), y, step * 0.91);
  });
}
function risk(d: Ink) {
  const c = d.c,
    r = known(d.p.m, c.seat!, c.at),
    danger = r.bad > 0;
  d.heading();
  if (c.view === "pair" && r.n <= 7) {
    const pitch = 232;
    // 初回に全員が見た白1の除外と鍋に出た材料から、袋の残りを色順で復元する。
    if (c.round !== 1) throw Error("初期の袋を追える1回目に限ります");
    const list = [...q.startBag];
    const remove = (chip: q.Chip) => {
      const i = list.indexOf(chip);
      if (i < 0) throw Error("袋の復元に失敗しました");
      list.splice(i, 1);
    };
    if (d.state.board.events.some(([round, , seat, t]) => round === 1 && seat === c.seat && t.endsWith("白1を除外")))
      remove("白1");
    for (const token of d.player.pot) remove(token.chip);
    if (list.length !== r.n) throw Error("初期の袋と残り枚数が違います");
    d.live.push((j) => {
      list.forEach((key, i) => {
        const x = 960 + (i - (list.length - 1) / 2) * pitch;
        const bad = r.white.includes(key);
        if (bad) d.dot(x, 458, 111 + 4 * Math.sin(j / 13), "#ffdfb1", fire, 6);
        d.icon(key, x, 458, 184);
      });
    });
  } else {
    const width = Math.min(142, 1510 / r.n);
    for (let i = 0; i < r.n; i++) {
      const hot = i >= r.n - r.bad,
        x = 960 + (i - (r.n - 1) / 2) * width;
      d.dot(x, 466, width * 0.36, hot ? "#ff8b67" : "#93dec4", hot ? fire : jade, 4);
      if (hot) d.txt("!", x, 466, width * 0.54, ink, 60, "Digits");
    }
    d.txt("いまの白　" + d.player.white, 960, 320, 56, sub);
  }
  const desc = danger ? "残り" + r.n + "枚のうち、危険なのは" + r.bad + "枚" : "残り" + r.n + "枚、どれでも安全";
  d.txt(desc, 960, 702, 75, danger ? fire : jade, 1640, "Heavy");
}
export function pot(d: Ink) {
  if (d.c.risk) return risk(d);
  if (d.c.view === "walk") return walk(d);
  if (d.c.view === "pot" || d.c.view === "spot" || d.c.view === "spiral") return focus(d);
  throw Error("鍋は図解、道、白の危険度、マスの拡大から選んでください");
}

export function shop(d: Ink) {
  const c = d.c,
    seat = c.seat!;
  const order = d.p.stats[c.round - 1].players[seat].order;
  const budget = q.result(d.player).coins;
  d.heading("買い物の予算は " + budget);
  const cost = order.map((k) => q.price(d.state.board.settings.books, k));
  if (!order.length) {
    d.icon("basket", 960, 456, 320);
    d.txt("今回は買わない", 960, 728, 80, ink);
    return;
  }
  if (order.length === 1) {
    d.icon(order[0], 960, 459, 350);
    d.txt(q.colorName(q.color(order[0])) + "を " + cost[0] + " で購入", 960, 729, 76, jade);
    return;
  }
  for (let i = 0; i < order.length; i++) {
    const x = 486 + i * 478;
    d.icon(order[i], x, 463, 282);
    d.txt(q.colorName(q.color(order[i])) + "　" + cost[i], x, 686, 62, ink, 450);
  }
  const total = cost[0] + cost[1];
  d.txt("＋", 725, 469, 88, sub);
  d.txt("＝", 1202, 469, 88, sub);
  d.icon("wallet", 1452, 442, 216);
  d.txt("合計　" + total, 1452, 686, 65, jade, 490, "Heavy");
}
