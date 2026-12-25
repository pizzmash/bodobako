import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { clamp } from "./paint.js";
import type { Clip } from "./script.js";
import { rate, samplesPerFrame as spf, waveform } from "./voice.js";

function source(name: string) {
  const b = execFileSync("ffmpeg", ["-v","error","-i",".studio/sound/" + name + ".wav",
    "-f","f32le","-ar",String(rate),"-ac","2","-"], { maxBuffer: 96 * 1024 * 1024 });
  const data = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
  let sum = 0, peak = 0;
  for (const v of data) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  if (!sum) throw Error("無音の素材 " + name);
  return { data, rms: Math.sqrt(sum / data.length), peak };
}

export function mix(clips: Clip[], output: string) {
  const end = clips.at(-1)!;
  const n = (end.start + end.frames) * spf;
  const master = new Float32Array(n * 2);
  const sounds = new Map<string, ReturnType<typeof source>>();
  const sound = (key: string) => {
    if (!sounds.has(key)) sounds.set(key, source(key));
    return sounds.get(key)!;
  };

  // 同じ曲のシーンは途切れずに再生。曲の頭と末尾は等電力で重ねる。
  let trackStart = 0;
  for (let i = 0; i < clips.length; i++) {
    const { music, start, frames } = clips[i];
    if (clips[i+1]?.music === music) continue;
    const stop = (start + frames) * spf;
    if (music !== "none") {
      const { data, rms, peak } = sound(music);
      const overlap = rate * 2, duration = data.length / 2 - overlap;
      const gain = Math.min(.0195 / rms, .16 / peak);
      const fade = Math.min(rate * .86, (stop - trackStart) / 3);
      const tail = stop === n ? 0 : Math.floor(fade * .58);
      for (let j = trackStart; j < Math.min(n, stop + tail); j++) {
        const pos = j - trackStart, k = pos % duration;
        const inOut = Math.min(1, pos / fade, (stop + tail - j) / (stop === n ? 2 * rate : fade));
        const t = pos >= duration && k < overlap ? k / overlap * Math.PI / 2 : Math.PI / 2;
        for (let channel = 0; channel < 2; channel++) {
          const sample = data[k * 2 + channel] * Math.sin(t) + (t < Math.PI / 2 ?
            data[(k + duration) * 2 + channel] * Math.cos(t) : 0);
          master[j * 2 + channel] += gain * inOut * sample;
        }
      }
    }
    trackStart = stop;
  }

  for (const c of clips) {
    if (c.effect && c.effect !== "none") {
      const { data, peak, rms } = sound(c.effect);
      const gain = Math.min(.24 / peak, .045 / rms) * (c.effect === "wind" ? .36 : c.effect === "surf" ? .32 : 1);
      for (let i = 0, start = c.start * spf * 2; i < data.length && start + i < master.length; i++)
        master[start + i] += data[i] * gain * clamp((data.length - i) / 2400);
    }
    if (c.audio) speak(c, c.audio, c.second ? .94 : 1, c.second ? .34 : 1);
    if (c.second) speak(c, c.second.audio, .34, .94);
  }

  function speak(c: Clip, path: string, left: number, right: number) {
    const samples = waveform(readFileSync(path));
    const pos = (c.start + c.lead) * spf;
    const aside = c.source === "privateComment";
    let sum = 0, count = 0;
    for (const v of samples) if (Math.abs(v) > 230) { sum += v * v; count++; }
    if (!count) throw Error("音声が小さすぎます " + path);
    const gain = (aside ? .119 : .132) / Math.sqrt(sum / count);
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i] * gain;
      const value = .86 * Math.tanh(v / .86) * Math.min(1, i / 190, (samples.length - i) / 480);
      const j = (pos + i) * 2;
      master[j] += left * value;
      master[j + 1] += right * value;
      if (aside && j + 7333 < master.length) {
        master[j + 5184] += value * .10;
        master[j + 7333] += value * .08;
      }
    }
  }
  execFileSync("ffmpeg", ["-hide_banner","-loglevel","error","-y","-f","f32le","-ar",String(rate),
    "-ac","2","-i","-","-af","highpass=f=44,acompressor=threshold=0.22:ratio=2.2:attack=12:release=105:makeup=1.18,alimiter=limit=0.84:level=0",
    "-c:a","pcm_s16le",output], { input: Buffer.from(master.buffer) });
}
