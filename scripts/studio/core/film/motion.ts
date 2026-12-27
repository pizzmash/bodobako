import { strict as assert } from "node:assert";
import { fps } from "./format.js";

// 切り替えの指定がない場所も含めて、短く別の絵が挟まる A→B→A を探す。
// 手や口の動きと圧縮ノイズを除くため、明るさの差と面積の両方を使う。
function difference(a: Uint8Array, b: Uint8Array) {
  assert.equal(a.length, b.length);
  let sum = 0, changed = 0;
  for (let i = 0; i < a.length; i++) {
    const distance = Math.abs(a[i] - b[i]);
    sum += distance;
    if (distance >= 18) changed++;
  }
  return { mean: sum / a.length, area: changed / a.length };
}

function substantial(change: ReturnType<typeof difference>) {
  return change.mean >= 3.5 && change.area >= .052;
}

// 呼び出し元は渡した配列を上書きしない。保持するのはワイプ１回分と直前のコマのみ。
export class MotionScan {
  private history: { pixels: Uint8Array; change: ReturnType<typeof difference> }[] = [];
  private candidates: { frame: number; length: number }[] = [];
  private jumps: number[] = [];
  private frames = 0;
  private starts: Set<number>;

  constructor(clips: { start: number }[], private readonly windowFrames = Math.ceil(.34 * fps)) {
    this.starts = new Set(clips.map(c => c.start));
  }

  push(pixels: Uint8Array) {
    const previous = this.history.at(-1);
    const change = previous ? difference(previous.pixels, pixels) : { mean: 0, area: 0 };
    if (change.mean > 38 && change.area > .4 && !this.starts.has(this.frames)) this.jumps.push(this.frames);
    if (substantial(change)) {
      for (let length = 1; length < this.history.length; length++) {
        const first = this.history.at(-length)!.change;
        if (!substantial(first)) continue;
        const net = difference(this.history.at(-length - 1)!.pixels, pixels);
        if (net.mean < .46 * Math.min(first.mean, change.mean) && net.area < .5 * Math.min(first.area, change.area)) {
          this.candidates.push({ frame: this.frames - length, length });
        }
      }
    }
    this.frames++;
    this.history.push({ pixels, change });
    if (this.history.length > this.windowFrames + 1) this.history.shift();
  }

  report() {
    return { frames: this.frames, boundaries: this.starts.size - 1, candidates: this.candidates, jumps: this.jumps };
  }
}
