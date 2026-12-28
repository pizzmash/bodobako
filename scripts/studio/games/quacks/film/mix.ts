import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { rate, samplesPerFrame as spf } from "../../../core/film/format.js";
import { waveform } from "../../../core/film/voice.js";
import { landings, type Clip } from "./script.js";

const effects = {
  chip: [0.06, 0.62, 0.15],
  bag: [3.24, 4, 0.116],
  water: [5.99, 6.85, 0.116],
  burst: [8.96, 9.7, 0.163],
  die: [12.06, 12.8, 0.145],
  gem: [15.1, 15.85, 0.127],
};
const unit = (x: number) => Math.min(1, Math.max(0, x));
function source(root: string, file: string) {
  const raw = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", root + "/music/" + file + ".wav", "-f", "f32le", "-ar", String(rate), "-ac", "2", "-"],
    { maxBuffer: 100 * 1024 ** 2 },
  );
  const data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  let peak = 0,
    ss = 0;
  for (const v of data) {
    peak = Math.max(peak, Math.abs(v));
    ss += v * v;
  }
  if (!ss || data.length < rate * 6) throw Error("素材の長さと音量を確認してください " + file);
  return { data, rms: Math.sqrt(ss / data.length), peak };
}

export function mix(root: string, clips: Clip[], output: string) {
  const last = clips.at(-1)!;
  const end = (last.start + last.frames) * spf;
  const master = new Float32Array(end * 2);
  let head = 0;
  const sources = new Map<string, ReturnType<typeof source>>();
  const load = (file: string) => {
    if (!sources.has(file)) sources.set(file, source(root, file));
    return sources.get(file)!;
  };
  // 曲の先頭と末尾を重ね、同じ曲のショットが続く間は途切れさせない。
  for (const [i, c] of clips.entries()) {
    if (c.music === clips[i + 1]?.music) continue;
    const stop = (c.start + c.frames) * spf;
    if (c.music !== "none") {
      const { data, rms, peak } = load(c.music);
      const gain = Math.min(0.018 / rms, 0.17 / peak);
      const blend = Math.round(rate * 1.4),
        cycle = data.length / 2 - blend;
      const fade = Math.min(rate, 0.38 * (stop - head));
      const tail = stop === end ? 0 : Math.floor(fade * 0.64);
      for (let j = head; j < Math.min(end, stop + tail); j++) {
        const u = j - head,
          k = u % cycle;
        const w = u >= cycle && k < blend ? ((k / blend) * Math.PI) / 2 : Math.PI / 2;
        const env = gain * unit(Math.min(u / fade, (stop + tail - j) / (stop === end ? rate * 2.3 : fade)));
        for (let ch = 0; ch < 2; ch++) {
          let v = data[k * 2 + ch] * Math.sin(w);
          if (w < Math.PI / 2) v += data[(k + cycle) * 2 + ch] * Math.cos(w);
          master[j * 2 + ch] += v * env;
        }
      }
    }
    head = stop;
  }
  for (const c of clips) {
    const raw = waveform(readFileSync(c.audio));
    let sum = 0,
      n = 0;
    for (const x of raw)
      if (Math.abs(x) > 225) {
        sum += x * x;
        n++;
      }
    if (!n || Math.ceil(raw.length / spf) !== c.amplitude.length)
      throw Error("音声の差し替え後は台本を再生成してください");
    const norm = 0.135 / Math.sqrt(sum / n);
    const offset = c.start * spf,
      lead = c.lead * spf;
    // 声の前後約200msで伴奏を下げる。効果音に合わせて声を動かさない。
    for (let j = 0; j < c.frames * spf; j++) {
      const k = j - lead;
      const v =
        1 -
        0.32 *
          unit(
            Math.min(
              j / lead,
              (k + rate * 0.22) / (rate * 0.18),
              (raw.length - k + rate * 0.3) / (rate * 0.28),
              (c.frames * spf - j) / (rate * 0.17),
            ),
          );
      const s = (offset + j) * 2;
      const speech =
        k < 0 || k >= raw.length
          ? 0
          : 0.9 * Math.tanh((raw[k] * norm) / 0.9) * unit(Math.min(k / 180, (raw.length - k) / 340));
      const pan = c.quote === undefined ? 0 : ((c.seat ?? 0) - 1.5) * 0.044;
      master[s] = v * master[s] + (1 - pan) * speech;
      master[s + 1] = v * master[s + 1] + (1 + pan) * speech;
    }
    if (!c.effect) continue;
    const [start, stop, level] = effects[c.effect];
    const pcm = load("foley").data.subarray(Math.round(start * rate) * 2, Math.round(stop * rate) * 2);
    let peak = 0;
    for (const v of pcm) peak = Math.max(peak, Math.abs(v));
    if (!peak) throw Error("効果音を確認してください " + c.effect);
    const times =
      c.lens === "pour"
        ? landings(c).map((j) => j * spf)
        : [c.atSound === undefined ? rate * 0.09 : lead + c.atSound * raw.length];
    for (const when of times) {
      for (let i = 0; i < pcm.length; i++) {
        const index = i + 2 * (offset + Math.round(when));
        if (index >= master.length) break;
        master[index] += pcm[i] * (level / peak) * unit(Math.min(i / 370, (pcm.length - i) / 6000));
      }
    }
  }
  // 48 kHz・4 ms のリミッタで生じる191サンプルの先読み遅延を補う。
  execFileSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "f32le",
      "-ar",
      String(rate),
      "-ac",
      "2",
      "-i",
      "-",
      "-af",
      "highpass=f=45,acompressor=threshold=0.23:ratio=2:attack=11:release=115:makeup=1.16,alimiter=limit=0.80:level=0:attack=4,atrim=start_sample=191,apad=pad_len=191,asetpts=N/SR/TB",
      "-c:a",
      "pcm_s16le",
      output,
    ],
    { input: Buffer.from(master.buffer) },
  );
}
