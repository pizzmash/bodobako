import { ink, jade, sub, seatColor } from "./art.js";
import { gold, type Ink, ease } from "./ink.js";
import { ratMarks } from "./script.js";
import type { Point } from "./capture.js";
import { q } from "../game.js";

const outline = (d: Ink, x: number, y: number, w: number, h: number, stroke = 7) => {
  d.box(x, y, w, h, "transparent", 16, ink, stroke + 7);
  d.box(x, y, w, h, "transparent", 16, gold, stroke);
};
const scoreImage = (d: Ink) => d.image({ at: d.c.at, board: true });
const first = (d: Ink) => d.state.seats.reduce((a, b) => (a.score < b.score ? b : a));

// 得点表の中の段階を案内する。自動処理の途中を捏造せず、報酬前の旗を拡大して順に読む。
function flags(d: Ink) {
  const { step, fact } = d.c;
  const x = 960,
    y = 424,
    k = 1.77;
  d.mask(x - 750, y - 250, 1500, 500, 34, () => {
    d.g.drawImage(scoreImage(d), x - 822 * k, y - 733 * k, 1400 * k, 1000 * k);
  });
  if (step) {
    const i = step.charCodeAt(0) - 65;
    const cx = x + (482 + 136 * i - 822) * k;
    d.live.push((j) => {
      const h = 3 * Math.sin(j / 13);
      outline(d, cx - 114 - h, 188 - h, 228 + 2 * h, 470 + 2 * h, 10);
    });
  }
  const msg = fact ?? "左から順に　A → B → C → D → E → F";
  d.txt(msg, 960, 768, 62, jade, 1720);
}

function rank(d: Ink, i: number, x: number, y: number, comment: string) {
  const p = d.state.seats[i];
  d.icon("seat" + i, x, y, 97);
  d.txt(d.name(i), x + 101, y, 54, seatColor[i], 193, "Heavy", "left");
  d.txt(p.score + "点", x + 305, y, 64, ink, 177, "Heavy", "left");
  if (comment) d.txt(comment, x + 518, y, 44, sub, 225, "Heavy", "left");
}
function board(d: Ink) {
  const { c } = d,
    k = 0.704,
    x = 71,
    y = 145;
  d.g.drawImage(scoreImage(d), x, y, 1400 * k, 1000 * k);
  const lx = 1460;
  const box = (u: number, v: number, w: number, h: number) => outline(d, x + u * k, y + v * k, w * k, h * k, 5);
  const leader = first(d);
  if (c.region === "route") {
    const p = d.player;
    const ns = [p.score, leader.score].map((n) => (n === 0 ? d.zeros[p.index] : d.ladder[n - q.seal(n)]));
    const a = Math.min(...ns.map((t) => t[0])),
      b = Math.min(...ns.map((t) => t[1]));
    const w = Math.abs(ns[1][0] - ns[0][0]),
      h = Math.abs(ns[1][1] - ns[0][1]);
    box(a - 60, b - 56, w + 120, h + 112);
    rank(d, leader.index, 1151, 304, "先頭");
    rank(d, p.index, 1151, 478, "");
    d.row(c.fact ?? "2人の間に注目", lx, 704, 728, 55, jade, 80);
  } else if (c.region === "score") {
    const players = [...d.state.seats].sort((a, b) => b.score - a.score);
    players.forEach((p, i) => rank(d, p.index, 1150, 250 + i * 119, i === 0 ? "先頭" : ""));
    if (c.fact) d.txt(c.fact, lx, 774, 54, jade, 750);
  } else if (c.region === "gains") {
    const p = d.player,
      [sx, sy] = d.ladder[p.score - q.seal(p.score)];
    box(sx - 50, sy - 46, 100, 92);
    d.icon("seat" + p.index, lx, 352, 206);
    d.txt(c.fact ?? d.name(p.index), lx, 570, 55, sub, 738);
    d.txt("合計 " + p.score + "点", lx, 730, 91, jade, 744);
  } else if (c.region === "steps") {
    box(407, 592, 832, 281);
    d.txt("報酬の順番", lx, 365, 66, ink, 717);
    d.txt("A 〜 F", lx, 520, 110, jade, 717);
    d.txt(c.fact ?? "左の旗から順に", lx, 709, 54, sub, 720);
  } else if (c.region === "conversion") {
    box(1065, 334, 181, 146);
    d.mask(lx - 265, 202, 530, 414, 28, () => d.g.drawImage(scoreImage(d), lx - 1156 * 3, 409 - 405 * 3, 4200, 3000));
    d.row(c.fact ?? "予算とルビーを勝利点に", lx, 737, 735, 57, jade);
  } else if (c.region === "unlock") {
    const n = d.state.board.round;
    const cx = 358 + 94 * (n - 1),
      cy = n % 2 ? 316 : 494;
    box(cx - 71, cy - 164, 142, 266);
    d.mask(lx - 177, 155, 354, 490, 48, () =>
      d.g.drawImage(scoreImage(d), lx - cx * 1.89, 400 - (cy - 35) * 1.89, 1400 * 1.89, 1000 * 1.89),
    );
    d.row(c.fact!, lx, 747, 748, 58, jade);
  } else {
    box(286, 154, 861, 430);
    d.txt("全 9 ラウンド", lx, 336, 78, ink, 740);
    d.icon("star", lx, 523, 165);
    d.row(c.fact ?? "勝利点が一番多い人の勝ち", lx, 723, 730, 53, jade, 75);
  }
}

function tails(d: Ink) {
  const { c, player: p } = d,
    lead = first(d),
    marks = ratMarks(p.score, lead.score);
  const loc = (n: number): Point => (n === 0 ? d.zeros[p.index] : d.ladder[n - q.seal(n)]);
  // 本体の得点マスの変換行列から、隣り合う2マスの間に描かれたしっぽを特定する。
  const path = Array.from({ length: lead.score - p.score + 1 }, (_, i) => loc(p.score + i));
  const xs = path.map(([x]) => x),
    ys = path.map(([, y]) => y);
  const l = Math.min(...xs),
    r = Math.max(...xs),
    u = Math.min(...ys),
    b = Math.max(...ys);
  const w = r - l + 134,
    h = b - u + 119;
  const vertical = b - u > r - l;
  const k = Math.min(2.73, (vertical ? 609 : 1233) / w, (vertical ? 685 : 373) / h);
  const cx = vertical ? 750 : 700,
    cy = vertical ? 490 : 459;
  const x = cx - ((r + l) * k) / 2,
    y = cy - ((u + b) * k) / 2;
  const left = cx - (w * k) / 2,
    top = cy - (h * k) / 2;
  d.mask(left, top, w * k, h * k, 25, () => {
    d.g.drawImage(scoreImage(d), x, y, 1400 * k, 1000 * k);
  });
  // 文字の上に駒が載るため、実際の得点と名前をその駒の真横に出す。
  for (const person of [p, lead]) {
    const [sx, sy] = loc(person.score);
    const px = x + sx * k,
      py = y + sy * k;
    const col = seatColor[person.index];
    const desc = d.name(person.index) + "　" + person.score + "点";
    if (vertical) {
      d.txt(desc, 260, py, 58, col, 370);
      const edge = px - (person.score ? 43 : 58) * k;
      d.rule(462, py, edge, py, col, 6);
      d.dot(edge, py, 10, col);
    } else {
      const ty = top + h * k + 112;
      const tx = person === lead ? Math.max(250, px) : Math.min(1152, px);
      d.txt(desc, tx, ty, 54, col, 386);
      d.rule(px, top + h * k - 6, tx, ty - 58, col, 6);
      d.dot(px, top + h * k - 6, 9, col);
    }
  }
  const markAt = (n: number) => {
    const [a, f] = loc(n),
      [v, g] = loc(n + 1);
    const i = n - q.seal(n);
    const dx = i < 12 ? 1 : i >= 26 && i < 37 ? -1 : 0,
      dy = i < 12 || (i >= 26 && i < 37) ? 0 : i < 26 ? 1 : -1;
    const cx = x + ((a + v) / 2 + dx * 24) * k,
      cy = y + ((f + g) / 2 + dy * 24) * k;
    return { cx, cy, rw: (dx ? 46 : 18) * k, rh: (dy ? 46 : 18) * k };
  };
  const area = marks.map(markAt);
  d.live.push((j) => {
    const t = (j - c.lead) / c.amplitude.length;
    area.forEach(({ cx, cy, rw, rh }, i) => {
      const glow = ease(14 * (t - 0.12 - (0.52 * i) / area.length));
      if (!glow) return;
      d.use(() => {
        d.g.globalAlpha = glow;
        outline(d, cx - rw, cy - rh, rw * 2, rh * 2, 6);
        if (vertical && marks.length > 1) {
          d.dot(left + w * k + 67, cy, 37, ink);
          d.txt(i + 1, left + w * k + 67, cy - 2, 47, gold, 67, "Digits");
        }
      });
    });
  });
  const tx = vertical ? 1460 : 1594,
    space = vertical ? 736 : 510;
  d.icon("rat" + p.index, tx, 294, 160);
  d.txt("しっぽ " + marks.length + "本", tx, 486, 82, jade, space);
  d.row(c.fact ?? "2人の差は " + (lead.score - p.score) + "点", tx, 681, space, 52, ink, 79);
}
export function scoreBoard(d: Ink) {
  d.txt(d.c.title, 960, 76, 67, ink, 1243, "Display");
  if (d.c.view === "rewards") flags(d);
  else if (d.c.view === "tails") tails(d);
  else board(d);
}
