import { createCanvas, loadImage, type Image } from "@napi-rs/canvas";
import type { Pieces } from "./pieces.js";
import { code, type Frame, type Library } from "./capture.js";
import { type Clip, type Production, framesFor } from "./script.js";
import { illustration, ink, seatColor } from "./art.js";

export const cream = "#fff9e8",
  gold = "#ffcf68",
  line = "#d3d6cb";
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (t: number) => 1 - (1 - clamp(t)) ** 3;
type Fonts = "Heavy" | "Body" | "Display" | "Digits";
type Align = "center" | "left" | "right";
const art = new Map<string, ReturnType<typeof illustration>>();
export class Album {
  constructor(
    readonly lib: Library,
    readonly pieces: Pieces,
  ) {}
  async forClip(p: Production, c: Clip) {
    const assets = new Map<string, Image>();
    for (const r of framesFor(p, c)) {
      const id = code(r);
      assets.set(id, await loadImage(this.lib.files[id]));
    }
    return new Ink(p, c, assets, this.lib.centers, this.lib.ladder, this.lib.zeros, this.pieces);
  }
}

const segmenter = new Intl.Segmenter("ja", { granularity: "word" });
export function split(text: string, limit: number, measure: (t: string) => number) {
  if (measure(text) <= limit) return [text];
  let best = Infinity,
    lines: string[] = [];
  const breaks = new Set(Array.from(segmenter.segment(text), (s) => s.index));
  for (let k = 1; k < text.length; k++) {
    const a = text.slice(0, k).trim(),
      b = text.slice(k).trim();
    if (
      !a ||
      !b ||
      /[「『（【〈#＋]/.test(a.at(-1)!) ||
      /^[。、？！」』）】〉…ぁぃぅぇぉゅょゃっッァィゥェォャュョー]/.test(b)
    )
      continue;
    const w = measure(a),
      v = measure(b);
    const cost =
      Math.abs(w - v) * 0.19 +
      Math.max(Math.max(w, v) - limit, 0) * 1.45 +
      Math.max(Math.max(w, v) - limit * 1.11, 0) * 6 +
      (breaks.has(k) ? 0 : 850) +
      (/[。！？]/.test(a.at(-1)!)
        ? 0
        : /[、」]/.test(a.at(-1)!)
          ? 15
          : /[はをへにとがでしらもる]/.test(a.at(-1)!)
            ? 245
            : 370) +
      (/[0-9０-９白黄青紫緑黒赤]$/.test(a) && /^[0-9０-９枚個点歩番位回]/.test(b) ? 1000 : 0) +
      (!/[。？！、」]$/.test(a) &&
      /^(は|を|へ|に|が|も|た[。い]|て|とき|し[てたま]|ます|ので|ません|です|なら|だけ|れば|られ|かも)/.test(b)
        ? 560
        : 0) +
      (/も$/.test(a) && /^ら/.test(b) ? 900 : 0);
    if (cost < best) {
      lines = [a, b];
      best = cost;
    }
  }
  if (!lines.length) throw Error("字幕の改行を確認してください " + text);
  return lines;
}

export class Ink {
  canvas = createCanvas(1920, 1080);
  g = this.canvas.getContext("2d");
  live: ((frame: number) => void)[] = [];
  minText = Infinity;
  minCaption = Infinity;
  lines: string[] = [];
  constructor(
    readonly p: Production,
    readonly c: Clip,
    private assets: Map<string, Image>,
    readonly centers: [number, number][],
    readonly ladder: [number, number][],
    readonly zeros: [number, number][],
    readonly pieces: Pieces,
  ) {}
  name(i: number) {
    return this.p.m.record.cast[this.p.m.table.ids[i]].name;
  }
  profile(i: number) {
    return this.p.edit.cast[this.p.m.table.ids[i]];
  }
  get state() {
    return this.p.m.positions[this.c.at];
  }
  get player() {
    return this.state.seats[this.c.seat ?? 0];
  }
  image(r: Frame | string) {
    const key = typeof r === "string" ? r : code(r);
    const img = this.assets.get(key);
    if (!img) throw Error("未撮影 " + key);
    return img;
  }
  use(draw: () => void) {
    this.g.save();
    draw();
    this.g.restore();
  }
  mask(x: number, y: number, w: number, h: number, r: number, draw: () => void) {
    this.use(() => {
      this.g.beginPath();
      this.g.roundRect(x, y, w, h, r);
      this.g.clip();
      draw();
    });
  }
  box(x: number, y: number, w: number, h: number, col: string, r = 20, edge = "", stroke = 2) {
    const g = this.g;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = col;
    g.fill();
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = stroke;
      g.stroke();
    }
  }
  dot(x: number, y: number, r: number, col: string, edge = "", w = 2) {
    const g = this.g;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = w;
      g.stroke();
    }
  }
  star(x: number, y: number, r: number, col = gold) {
    const g = this.g;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        l = i % 2 === 0 ? r : r * 0.32;
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    g.closePath();
    g.fillStyle = col;
    g.fill();
  }
  rule(x: number, y: number, u: number, v: number, col = line, w = 2) {
    const g = this.g;
    g.beginPath();
    g.strokeStyle = col;
    g.lineWidth = w;
    g.lineCap = "round";
    g.moveTo(x, y);
    g.lineTo(u, v);
    g.stroke();
  }
  fit(img: Image, x: number, y: number, w: number, h: number) {
    const scale = Math.min(w / img.width, h / img.height);
    const width = img.width * scale,
      height = img.height * scale;
    this.g.drawImage(img, x + (w - width) / 2, y + (h - height) / 2, width, height);
  }
  icon(key: string, x: number, y: number, d: number) {
    if (d <= 0) return;
    if (!this.pieces.has(key) && !art.has(key)) art.set(key, illustration(key));
    this.g.drawImage(this.pieces.get(key) ?? art.get(key)!, x - d / 2, y - d / 2, d, d);
  }
  measure(s: string, n: number, font: Fonts = "Heavy") {
    this.g.font = n + "px " + font + ", Heavy";
    return this.g.measureText(s).width;
  }
  txt(
    s: string | number,
    x: number,
    y: number,
    n: number,
    col = ink,
    max = 1820,
    font: Fonts = "Heavy",
    align: Align = "center",
  ) {
    const g = this.g,
      t = String(s);
    const width = this.measure(t, n, font);
    if (width > max) {
      n = Math.floor((n * max) / width);
      g.font = n + "px " + font + ", Heavy";
    }
    if (t) this.minText = Math.min(this.minText, n);
    g.fillStyle = col;
    g.textAlign = align;
    g.textBaseline = "alphabetic";
    const m = g.measureText("国Q");
    g.fillText(t, x, y + (font === "Digits" ? n * 0.35 : (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2));
    return n;
  }
  row(
    text: string,
    x: number,
    y: number,
    width: number,
    n: number,
    col = ink,
    lineHeight = n * 1.32,
    font: Fonts = "Heavy",
  ) {
    const parts = text.includes("|") ? text.split("|") : split(text, width, (t) => this.measure(t, n, font));
    if (parts.length > 2) throw Error("2行以内にしてください " + text);
    parts.forEach((t, i) => this.txt(t, x, y + (i - (parts.length - 1) / 2) * lineHeight, n, col, width, font));
  }
  person(i: number, x: number, y: number, n = 100) {
    this.icon("coin" + i, x, y, n);
    this.txt(this.name(i), x + n * 0.67, y, n * 0.52, seatColor[i], n * 1.5, "Heavy", "left");
  }
  heading(t = this.c.title, col = ink, n = 83, y = 183) {
    this.txt(t, 960, y, n, col, 1620, "Display");
  }
  header() {
    const g = this.g,
      c = this.c;
    const bg = g.createRadialGradient(940, 365, 46, 960, 450, 1120);
    bg.addColorStop(0, "#fffdf6");
    bg.addColorStop(1, "#fcefd6");
    g.fillStyle = bg;
    g.fillRect(0, 0, 1920, 1080);
    if (c.round) {
      this.txt("第" + c.round + "回", 1818, 78, 44, "#516967", 260, "Heavy", "right");
      if (c.seat !== undefined && c.scene !== "cast" && c.scene !== "review") this.person(c.seat, 125, 77, 103);
    }
    this.box(0, 878, 1920, 202, "#112f3e", 0);
  }
  subtitles() {
    const c = this.c,
      speaking = c.quote !== undefined;
    const name = speaking ? this.name(c.seat!) : "";
    const width = speaking ? 1500 : 1710;
    const lines = split(c.text, width, (t) => this.measure(t, 61));
    this.lines = lines;
    const n = Math.min(61, ...lines.map((t) => Math.floor((61 * width) / this.measure(t, 61))));
    this.minCaption = n;
    const strip = createCanvas(1920, 196),
      ctx = this.g;
    this.g = strip.getContext("2d");
    if (speaking) {
      const col = ["#ffae99", "#acd6ff", "#ffda78", "#96efc4"][c.seat!];
      this.txt(name, 173, 98, 51, col, 142, "Display");
      this.rule(282, 54, 282, 142, col, 4);
    }
    lines.forEach((t, i) =>
      this.txt(t, speaking ? 1075 : 960, 98 + (i - (lines.length - 1) / 2) * 79, n, cream, width),
    );
    this.g = ctx;
    this.live.push((j) => {
      const k = j - c.lead;
      if (k >= 0 && k < c.amplitude.length) this.g.drawImage(strip, 0, 880);
    });
  }
  // 1枚の背景の上で、説明中の対象だけを動かす。
  finish() {
    this.subtitles();
    const base = this.canvas;
    this.canvas = createCanvas(1920, 1080);
    this.g = this.canvas.getContext("2d");
    return (j: number) => {
      this.g.drawImage(base, 0, 0);
      for (const draw of this.live) draw(j);
      return this.canvas;
    };
  }
}
