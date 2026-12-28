import { createCanvas } from "@napi-rs/canvas";

export const W = 1920, H = 1080;
export const ink = "#062939", dark = "#041a2c", cream = "#fff7dc", gold = "#ffd15b", mint = "#70f5e1";
export const clamp = (n: number) => Math.min(1, Math.max(n, 0));
export const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
// 札や強調枠を出す前は、丸め誤差で微小な正の値を返さない。
export const pop = (n: number) => n <= 0 ? 0 : 1 + 2.55 * (clamp(n) - 1) ** 3 + 1.55 * (clamp(n) - 1) ** 2;
const pi = Math.PI;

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
}
