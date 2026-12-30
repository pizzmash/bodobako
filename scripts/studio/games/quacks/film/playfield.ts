import { createCanvas } from "@napi-rs/canvas";
import { q } from "../game.js";
import { ink, jade, fire, sub, seatColor } from "./art.js";
import { clamp, ease, gold, type Ink } from "./ink.js";
import type { Point } from "./capture.js";
import { known, landings, previousMove, values } from "./script.js";

const clear = "transparent";
const rx = 1418;
const label = (d: Ink, msg: string, y = 742, n = 58, color = ink) => d.row(msg, rx, y, 805, n, color, n * 1.31);
type Crop = { x: number; y: number; w: number; h: number; sx: number; sy: number; k: number };
const bowl: Crop = { x: 40, y: 149, w: 931, h: 689, sx: 759, sy: 519, k: 0.668 };
const full: Crop = { ...bowl, sx: 750, y: 135, h: 715, sy: 690, k: 0.514 };
const glass = (sx: number, sy: number, k: number): Crop => ({ x: rx - 398, y: 179, w: 796, h: 438, sx, sy, k });

function point({ x, y, w, h, sx, sy, k }: Crop, [a, b]: Point): Point {
  return [x + w / 2 + (a - sx) * k, y + h / 2 + (b - sy) * k];
}
function cut(d: Ink, c: Crop, at: number, seat: number) {
  const [x, y] = point(c, [0, 0]);
  d.mask(c.x, c.y, c.w, c.h, 46, () => {
    d.g.drawImage(d.image({ at, seat }), x, y, 1500 * c.k, 1380 * c.k);
  });
}
// 数字は元の鍋にあるものを読む。強調はチップの外側だけに付ける。
function halo(d: Ink, [x, y]: Point, r: number, color = gold, w = 7) {
  d.dot(x, y, r, clear, ink, w + 6);
  d.dot(x, y, r, clear, color, w);
}
function highlight(d: Ink, c: Crop, pos: number, color = gold) {
  const [x, y] = point(c, d.centers[pos]);
  d.live.push((j) => halo(d, [x, y], c.k * (58 + 1.4 * Math.sin(j / 12)), color, c.k > 1 ? 8 : 5));
}
function cropFor(d: Ink, positions: number[], limit = 2.32) {
  const xs = positions.map((i) => d.centers[i][0]),
    ys = positions.map((i) => d.centers[i][1]);
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys);
  const k = Math.min(limit, 756 / (r - l + 140), 414 / (b - t + 140));
  const sx = Math.min(1500 - 398 / k, Math.max(398 / k, (l + r) / 2));
  const sy = Math.max(219 / k, (t + b) / 2);
  return glass(sx, sy, k);
}
function pin(d: Ink, c: Crop, pos: number, rest: number[]) {
  for (const n of new Set(rest)) {
    if (n !== pos) halo(d, point(c, d.centers[n]), 55 * c.k, "#fff8df", c.k > 1 ? 6 : 4);
  }
  highlight(d, c, pos);
}

// 固定した鍋と、その中で今動いている部分を同時に表示。拡大窓の位置は着地まで変えない。
function pour(d: Ink) {
  const { c } = d,
    seat = c.seat!,
    seq = values(c);
  const times = landings(c);
  const cache = seq.map((at) => {
    const before = previousMove(d.p.m, seat, at);
    const a = d.p.m.positions[before].seats[seat],
      b = d.p.m.positions[at].seats[seat];
    const last = b.pot.at(-1)!;
    const start = q.end(a),
      n = last.pos - start;
    const route = Array.from({ length: n + 1 }, (_, i) => start + i);
    const crops = [bowl, cropFor(d, route, 1.96)];
    const plates = [before, at].map((state) => {
      const frame = createCanvas(1920, 740);
      const g = d.g;
      d.g = frame.getContext("2d");
      d.g.translate(0, -125);
      for (const region of crops) cut(d, region, state, seat);
      d.g = g;
      return frame;
    });
    return { a, b, last, start, n, crops, plates };
  });
  d.live.push((j) => {
    const time = clamp((j - c.lead) / c.amplitude.length) * cache.length;
    const idx = Math.min(cache.length - 1, Math.floor(time));
    const { a, b, last, start, n, crops, plates } = cache[idx];
    const begin = c.lead + ((idx + 0.08) * c.amplitude.length) / cache.length;
    const step = clamp((j - begin) / (times[idx] - begin)) * n;
    const finished = step >= n;
    d.g.drawImage(plates[+finished], 0, 125);
    for (const region of crops) {
      if (finished) {
        halo(
          d,
          point(region, d.centers[last.pos]),
          region.k * 58,
          b.stopped === "バースト" ? "#ff8456" : gold,
          region.k > 1 ? 8 : 5,
        );
        continue;
      }
      const i = Math.floor(step),
        f = ease(step - i);
      const [x, y] = point(region, d.centers[start + i]),
        [u, v] = point(region, d.centers[start + i + 1]);
      const px = x + (u - x) * f,
        py = y + (v - y) * f;
      // 通り過ぎた空きマスを順に点灯。直前の材料を上書きしない。
      for (let z = 1; z <= i; z++) d.dot(...point(region, d.centers[start + z]), 10 * region.k, gold, ink, 3);
      halo(d, [px, py], region.k * 57, gold, region.k > 1 ? 8 : 5);
      if (step > 0) d.icon(last.chip, px, py, region.k * 96 * ease(step * 2));
    }
    const bad = finished && b.stopped === "バースト";
    d.icon(last.chip, 1120, 741, 171);
    d.txt(q.chipName(last.chip) + "　" + n + "歩", 1534, 691, 64, ink, 614);
    const msg =
      c.fact ??
      (bad ? "白 " + b.white + "　上限 " + b.limit + " を超えた！" : "白の合計　" + a.white + " → " + b.white);
    d.txt(msg, 1534, 790, 55, bad ? fire : jade, 632);
  });
}
function award(d: Ink, pos: number) {
  const c = d.c,
    cell = q.track[pos];
  const pts = c.show === "points",
    ruby = c.show === "sign",
    coins = c.show === "judge";
  const [x, y] = d.centers[pos];
  const k = pos === 53 ? 2.95 : 3.18;
  const crop = glass(x, y, k);
  cut(d, crop, c.at, c.seat!);
  const [cx, cy] = point(crop, [x, y]);
  if (pts || ruby || coins) {
    const dx = ruby ? 42 : pts && pos !== 53 ? -21 : 0;
    const dy = ruby ? -12 : pts ? (pos === 53 ? 24 : 14) : -19;
    const w = ruby ? 16 : pts ? 25 : pos === 53 ? 36 : 28,
      h = ruby ? 16 : 22;
    for (const [stroke, t] of [
      [ink, 14],
      [gold, 7],
    ] as const)
      d.box(cx + (dx - w) * k, cy + (dy - h) * k, w * k * 2, h * k * 2, clear, 19, stroke, t);
    d.icon(pts ? "star" : ruby ? "gem" : "wallet", 1130, 739, 156);
    const msg = pts ? "勝利点　" + cell.vp + "点" : ruby ? "ルビーの印" : "予算　" + cell.coins;
    d.txt(c.fact ?? msg, 1530, 739, 71, ruby ? fire : jade, 639);
  } else {
    highlight(d, crop, pos);
    label(d, c.fact ?? cell.vp + "点　　予算 " + cell.coins);
  }
}
function risk(d: Ink) {
  const { at, seat } = d.c;
  const p = d.player,
    { bad, n, white } = known(d.p.m, seat!, at);
  const row =
    d.c.figures?.map((f) => f.art) ??
    d.state.hidden[p.index].bag
      .filter((k) => d.c.round === 1 || white.includes(k))
      .sort((a, b) => q.chips.indexOf(a) - q.chips.indexOf(b));
  d.txt("白の合計　" + p.white + " ／ " + p.limit, rx, 245, 64, ink, 788);
  const pitch = Math.min(225, 790 / row.length);
  row.forEach((key, i) => {
    const x = rx + pitch * (i - (row.length - 1) / 2);
    const danger = white.some((k) => k === key);
    if (danger) halo(d, [x, 478], pitch * 0.46, "#f36842", 7);
    d.icon(key, x, 478, pitch * 0.82);
    if (danger) {
      const dx = x + pitch * 0.33;
      const dy = 478 - pitch * 0.33;
      d.dot(dx, dy, 27, fire, ink, 2);
      d.txt("!", dx, dy, 42, "#ffffff", 35);
    }
  });
  if (!row.length) d.icon("safe", rx, 477, 196);
  label(d, "残り " + n + "枚のうち", 679, 51, sub);
  label(d, "危険な白は " + bad + "枚", 780, 67, bad ? fire : jade);
}
function notes(d: Ink) {
  const { figures = [], fact, reveal, seat, tone } = d.c,
    p = d.player;
  const n = figures.length;
  const pitch = n === 1 ? 755 : n === 2 ? 436 : 289;
  const w = n === 1 ? 277 : n === 2 ? 239 : 178;
  const y = fact ? 381 : 431;
  d.live.push((j) => {
    figures.forEach(({ art, label, join }, i) => {
      const when = reveal?.[i],
        t = when ? ease((j - d.c.lead - when * d.c.amplitude.length) / 9) : 1;
      if (!t) return;
      const x = rx + (i - (n - 1) / 2) * pitch;
      d.use(() => {
        d.g.globalAlpha = t;
        const positive = tone === "safe" && i === n - 1;
        const color = tone === "danger" && i === n - 1 ? fire : positive ? jade : ink;
        if (join) d.txt(join, x - pitch / 2, y, 49, sub, 68);
        if (/^[+−]?\d+$/.test(art)) d.txt(art, x, y, w * 0.82, color, w * 1.05, "Digits");
        else {
          const key = art === "drop" || art === "rat" ? art + seat : art;
          d.icon(key, x, y, w * t);
        }
        if (label) d.row(label, x, y + w / 2 + 74, pitch - 23, 49, color, 61);
      });
    });
  });
  if (!n) {
    const last = p.pot.at(-1);
    d.icon(last?.chip ?? "drop" + seat, rx, 413, 292);
  }
  if (fact) label(d, fact, 750, 52, tone === "danger" ? fire : jade);
}

export function playfield(d: Ink) {
  const { c, player: p } = d,
    seat = c.seat!;
  d.txt(c.title, 960, 74, 66, c.tone === "danger" ? fire : ink, 1245, "Display");
  if (c.lens === "pour") return pour(d);
  const bottle = c.lens === "bottle";
  const left = bottle ? full : bowl;
  cut(d, left, c.at, seat);
  const pos =
    c.mark === "origin"
      ? p.origin
      : typeof c.mark === "number"
        ? c.mark
        : c.lens === "award" || c.lens === "next" || c.mark === "judge"
          ? q.result(p).pos
          : q.end(p);
  const rest = c.rings ?? (c.lens === "start" ? [p.drop] : c.lens === "zoom" && c.mark === "judge" ? [q.end(p)] : []);
  if (bottle) {
    const cx = 1310,
      cy = 1170;
    halo(d, point(left, [cx, cy]), 67);
    cut(d, { ...glass(cx, cy, 1.56), x: rx - 283, w: 566 }, c.at, seat);
    label(d, c.fact ?? (p.bottle ? "満杯　白を1枚戻せる" : "空　補充まで使えない"));
    return;
  }
  pin(d, left, pos, rest);
  if (c.risk) return risk(d);
  if (c.lens === "award" || c.lens === "next") return award(d, pos);
  if (c.lens === "start" || c.lens === "zoom") {
    const region = cropFor(d, [pos, ...rest]);
    cut(d, region, c.at, seat);
    pin(d, region, pos, rest);
    if (c.lens === "start") {
      const step = p.origin - p.drop;
      label(d, c.fact ?? "雫から " + step + "歩先が|今回のスタート", 736, 56);
    } else label(d, c.fact ?? (c.mark === "judge" ? "ここが判定マス" : "ここがスタート"));
    return;
  }
  if (c.lens === "dice") {
    d.icon("face" + c.key, rx, 425, 308);
    label(d, c.fact ?? c.key!, 722, 67, jade);
    return;
  }
  notes(d);
}

export function duet(d: Ink) {
  const { c } = d;
  d.txt(c.title, 960, 74, 65, ink, 1270, "Display");
  c.pair!.forEach((seat, i) => {
    const x = 507 + 906 * i;
    const p = d.state.seats[seat],
      award = q.result(p);
    const pos = c.show === "white" || c.show === "tail" ? q.end(p) : award.pos;
    const half: Crop = { ...bowl, x: x - 382, y: 128, w: 764, h: 564, k: 0.547 };
    cut(d, half, c.at, seat);
    highlight(d, half, pos);
    d.person(seat, x - 285, 782, 95);
    const msg =
      c.show === "white"
        ? "白 " + p.white + " ／ " + p.limit
        : c.show === "points"
          ? award.vp + "点"
          : c.show === "tail"
            ? "位置 " + pos
            : c.show === "sign"
              ? "予算 " + award.coins
              : "判定 " + pos + "番";
    d.txt(msg, x + 131, 781, 57, p.stopped === "バースト" ? fire : seatColor[seat], 420);
  });
}
