import { createCanvas, loadImage, type Image } from "@napi-rs/canvas";
import { existsSync } from "node:fs";
import { hellapagosKinds, type HellapagosKind } from "../../../packages/shared/src/games/hellapagos/cards.js";
import { loadFonts } from "./fonts.js";
import { actor, actors, illustrations, isPiece, type Mood } from "./script.js";
import { piece } from "./piece.js";

export const W = 1920, H = 1080;
export const ink = "#062939", dark = "#041a2c", cream = "#fff7dc", gold = "#ffd15b", mint = "#70f5e1";
export const clamp = (n: number) => Math.min(1, Math.max(n, 0));
export const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
export const pop = (n: number) => 1 + 2.55 * (clamp(n) - 1) ** 3 + 1.55 * (clamp(n) - 1) ** 2;
const pi = Math.PI;
const moods = { calm: 0, happy: 1, angry: 2, worried: 3, surprised: 4, sad: 3, confident: 5 };
const assets: Record<string, Image> = {};

export async function loadAssets(contest = false) {
  await loadFonts();
  for (const name of contest ? [] : ["HARBOR", ...illustrations]) {
    const path = ".studio/art/" + name + ".png";
    if (existsSync(path)) assets[name] = await loadImage(path);
  }
  await Promise.all([...(contest ? [] : actors), "shore", "weather", "voyage", "actions", "items"].map(async id => {
    const path = id === id.toUpperCase() ? `.studio/art/${id}.png` : `packages/client/public/hellapagos/${id}.webp`;
    assets[id] = await loadImage(path);
  }));
}

type Font = "Heavy" | "Body" | "Display" | "Digits";
type Align = "left" | "center" | "right";

export class Paint {
  canvas = createCanvas(W, H);
  g = this.canvas.getContext("2d");
  minCaption = Infinity;

  group(draw: () => void) {
    this.g.save();
    draw();
    this.g.restore();
  }

  rect(x: number, y: number, w: number, h: number, fill: string, radius = 0, stroke = "", line = 2) {
    const g = this.g;
    g.beginPath();
    if (radius) g.roundRect(x, y, w, h, radius);
    else g.rect(x, y, w, h);
    g.fillStyle = fill;
    g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = line; g.stroke(); }
  }

  shade(x: number, y: number, w: number, h: number, colors: string[], along = false) {
    const g = this.g;
    const gradient = g.createLinearGradient(x, y, x + (along ? w : 0), y + (along ? 0 : h));
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    g.fillStyle = gradient;
    g.fillRect(x, y, w, h);
  }

  circle(x: number, y: number, r: number, fill: string, stroke = "", width = 3) {
    const g = this.g;
    g.beginPath();
    g.arc(x, y, r, 0, 2 * pi);
    g.fillStyle = fill;
    g.fill();
    if (stroke) { g.lineWidth = width; g.strokeStyle = stroke; g.stroke(); }
  }

  shape(p: number[], color: string) {
    const g = this.g;
    g.beginPath();
    g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }

  ribbon(x: number, y: number, w: number, h: number, color: string, offset = h * .22) {
    this.shape([x + offset, y, x + w, y, x + w - offset, y + h, x, y + h], color);
  }

  star(x: number, y: number, r: number, color: string) {
    const a = .26 * r;
    this.shape([x, y - r, x + a, y - a, x + r, y, x + a, y + a, x, y + r, x - a, y + a,
      x - r, y, x - a, y - a], color);
  }

  // y は文字の中心。日本語と数字のメトリクス差を字面で吸収する。
  text(value: string | number, x: number, y: number, size: number, color = cream, align: Align = "center",
    font: Font = "Heavy", max = W, outline = 0, edge = ink) {
    const g = this.g, text = String(value);
    g.font = size + "px " + font + ", Heavy";
    g.textAlign = align;
    g.textBaseline = "alphabetic";
    const width = g.measureText(text).width;
    if (width > max) {
      size = Math.floor(size * max / width);
      g.font = size + "px " + font + ", Heavy";
    }
    const metrics = g.measureText("国Q");
    const baseline = y + (font === "Digits" ? size * .35 :
      (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2);
    if (outline) {
      g.strokeStyle = edge;
      g.lineWidth = outline;
      g.lineJoin = "round";
      g.strokeText(text, x, baseline);
    }
    g.fillStyle = color;
    g.fillText(text, x, baseline);
    return size;
  }

  image(name: string, x: number, y: number, w: number, h: number, col = 0, row = 0, cols = 1, rows = 1,
    focalX = .5, focalY = .5) {
    const img = assets[name];
    if (!img) throw Error("映像素材がありません " + name);
    const sw = img.width / cols, sh = img.height / rows;
    const scale = Math.max(w / (sw - 2), h / (sh - 2));
    const aw = w / scale, ah = h / scale;
    this.g.drawImage(img, sw * col + (sw - aw) * focalX, sh * row + (sh - ah) * focalY, aw, ah, x, y, w, h);
  }

  item(kind: HellapagosKind | "wood" | "rafts", x: number, y: number, d: number) {
    const n = kind === "wood" ? 34 : kind === "rafts" ? 35 : hellapagosKinds.indexOf(kind);
    this.group(() => {
      this.circle(x, y, d / 2, cream);
      this.g.clip();
      this.image("items", x - d / 2, y - d / 2, d, d, n % 6, Math.floor(n / 6), 6, 6);
    });
  }

  avatar(id: string, x: number, bottom: number, d: number, mood: Mood = "calm", speaking = false) {
    if (isPiece(id)) return piece(this, id, x, bottom, d, { mood, level: speaking ? .8 : 0 });
    const n = mood === "calm" && speaking ? 5 : moods[mood];
    this.image(actor(id), x - d / 2, bottom - d, d, d, n % 3, Math.floor(n / 3), 3, 2);
  }

  portrait(id: string, x: number, y: number, size: number, color: string, mood: Mood = "calm") {
    if (isPiece(id)) return piece(this, id, x, y + size * .49, size, { mood, shadow: false });
    this.group(() => {
      this.circle(x, y, size / 2, color, ink, 6);
      this.g.clip();
      this.avatar(id, x, y + size * .77, size * 1.24, mood);
    });
  }

  compass(x: number, y: number, r: number, time: number, color = "#fff8de55") {
    this.group(() => {
      this.g.translate(x, y);
      this.g.rotate(time * .055);
      this.circle(0, 0, r, "transparent", color, 2);
      this.circle(0, 0, r * .94, "transparent", color, 2);
      for (let j = 0; j < 80; j++) {
        this.g.rotate(pi / 40);
        this.rect(-1, r * .94, j % 10 === 0 ? 6 : 2, j % 5 === 0 ? 32 : 12, color);
      }
    });
  }
}
