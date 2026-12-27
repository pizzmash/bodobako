import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { digest } from "../digest.js";
import { rate, samplesPerFrame } from "./format.js";

export interface SpeechInput {
  text: string;
  speaker: number;
  speedScale: number;
  pitchScale: number;
  intonationScale: number;
  prePhonemeLength: number;
  postPhonemeLength: number;
  volumeScale: number;
  outputSamplingRate: number;
  outputStereo: boolean;
}

export interface SpeechEngine {
  version: string;
  synthesize(input: SpeechInput): Promise<Buffer | { pcm: Buffer; kana: string }>;
}

export function nemo(url = process.env.VOICEVOX_URL ?? "http://127.0.0.1:50127"): SpeechEngine {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw Error("ローカル音声エンジンを指定してください");
  let checked = false;
  async function api(path: string, body?: unknown, get = false) {
    const r = await fetch(url + "/" + path, { method: get ? "GET" : "POST", redirect: "error",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
    if (!r.ok) throw Error("VOICEVOX API " + path.split("?")[0] + " HTTP " + r.status);
    return r;
  }
  return {
    version: "VOICEVOX-Nemo-0.26.0",
    async synthesize({ text, speaker, ...settings }) {
      if (!checked) {
        const meta = await (await api("engine_manifest", undefined, true)).json();
        if (meta.name !== "VOICEVOX Nemo Engine" || await (await api("version", undefined, true)).json() !== "0.26.0") throw Error("Nemo 0.26.0 を起動してください");
        checked = true;
      }
      const query = await (await api("audio_query?speaker=" + speaker + "&text=" + encodeURIComponent(text))).json();
      const res = await api("synthesis?speaker=" + speaker, { ...query, ...settings });
      return { pcm: Buffer.from(await res.arrayBuffer()), kana: query.kana ?? "" };
    },
  };
}

// この工程の入力はエンジンが返す48kHz 16bit モノラルPCM。ヘッダの長さを決め打ちしない。
export function waveform(data: Buffer) {
  let p = 12, format = false;
  while (p + 8 <= data.length) {
    const tag = data.toString("ascii", p, p + 4), size = data.readUInt32LE(p + 4);
    p += 8;
    if (tag === "fmt " && size >= 16) format = data.readUInt16LE(p) === 1 && data.readUInt16LE(p+2) === 1 &&
      data.readUInt32LE(p+4) === rate && data.readUInt16LE(p+14) === 16;
    if (format && tag === "data" && size > 0 && p + size <= data.length) {
      const samples = new Int16Array(data.buffer, p + data.byteOffset, size / 2);
      let start = 0, end = samples.length;
      while (start < end && Math.abs(samples[start]) < 75) start++;
      while (end > start && Math.abs(samples[end - 1]) < 75) end--;
      if (end - start < 2400) throw Error("音声が短すぎます");
      return samples.subarray(Math.max(0, start - 1800), Math.min(samples.length, end + 2900));
    }
    p += size + size % 2;
  }
  throw Error("音声の形式が不正です");
}

export function amplitudes(samples: Int16Array) {
  const result: number[] = [];
  for (let i = 0; i < samples.length; i += samplesPerFrame) {
    let sum = 0;
    for (let j = i; j < Math.min(samples.length, i + samplesPerFrame); j++) sum += samples[j] ** 2;
    result.push(Math.min(1, Math.sqrt(sum / samplesPerFrame) / 2850));
  }
  return result.map((a, i) => Math.max(a, (result[i-1] ?? 0) * .8, (result[i+1] ?? 0) * .52));
}

export async function prepareSpeech(engine: SpeechEngine, cache: string, input: SpeechInput) {
  if (!input.text) return { audio: "", amplitude: [] as number[] };
  mkdirSync(cache, { recursive: true, mode: 0o700 });
  const audio = cache + "/" + digest([engine.version, input]).slice(0, 32) + ".wav";
  if (!existsSync(audio)) {
    const result = await engine.synthesize(input);
    const data = Buffer.isBuffer(result) ? result : result.pcm;
    waveform(data);
    if (!Buffer.isBuffer(result) && result.kana)
      writeFileSync(audio + ".kana", result.kana, { mode: 0o600 });
    writeFileSync(audio + ".tmp", data, { mode: 0o600 });
    renameSync(audio + ".tmp", audio);
  }
  return { audio, amplitude: amplitudes(waveform(readFileSync(audio))) };
}
