import { readFileSync, writeFileSync } from "node:fs";
import { fps } from "../../../core/film/format.js";
import { nemo, prepareSpeech, type SpeechEngine } from "../../../core/film/voice.js";
import type { Clip, Production, Shot } from "./script.js";

export const voices = ["男声2", "男声1", "男声3", "女声4", "女声3", "女声1", "女声6", "女声2", "女声5"];
const rewardNames: Record<string, string> = { A: "エー", B: "ビー", C: "シー", D: "ディー", E: "イー", F: "エフ" };
const steps = ["", "いっぽ", "ニホ", "さんぽ", "ヨンホ", "ごほ", "ろっぽ", "ななほ", "はっぽ", "きゅうほ", "じゅっぽ"];
export function reading(text: string) {
  return text
    .replace(/[０-９]/g, (v) => v.normalize("NFKC"))
    .replaceAll("薬ビン", "くすりびん")
    .replace(/空(?=の|。|です|に|だ)/g, "カラ")
    .replaceAll("止めま", "とめま")
    .replaceAll("1投目", "いっとうめ")
    .replaceAll("小札", "こふだ")
    .replaceAll("札", "ふだ")
    .replaceAll("色付き", "いろつき")
    .replaceAll("雫", "しずく")
    .replaceAll("鍋", "なべ")
    .replaceAll("勝利点", "しょうりてん")
    .replaceAll("判定マス", "はんていマス")
    .replaceAll("ゴウ", "ゴー")
    .replaceAll("橙", "オレンジ")
    .replace(/黄色?/g, "きいろ")
    .replaceAll("×", "かける")
    .replace(/(白|黒|緑|きいろ|青|赤|紫|オレンジ)([1234])(?![0-9個点歩枚番人])/g, (_, c, d) =>
      c === "白" && d === "4" ? "しろよん" : c + "の" + ["", "いち", "に", "さん", "よん"][d],
    )
    .replace(/#([0-9]+)/g, "$1番")
    .replaceAll("＋", "プラス")
    .replaceAll("→", "から")
    .replace(/([0-9]+)\/([0-9]+)/g, "$2分の$1")
    .replace(/(\d+)分の(?=\d)/g, "$1ブンノ")
    .replace(/([A-F])(?![A-Za-z])/g, (_, s) => rewardNames[s])
    .replaceAll("AI", "エーアイ")
    .replaceAll("〜", "から")
    .replace(/(\d+)歩/g, (_, n) => steps[+n] || n + "歩")
    .replace(/([。！？])　/g, "$1")
    .replaceAll("　", "、");
}
export function voiceSettings(s: Shot, id: number) {
  return {
    text: s.reading ?? reading(s.text),
    speaker: id,
    speedScale: s.speed ?? (id === 10001 ? 1.055 : id === 10007 ? 1.11 : id === 10000 ? 1.065 : 1.09),
    pitchScale: 0,
    intonationScale: id === 10001 ? 1.08 : 1.12,
    prePhonemeLength: 0.1,
    postPhonemeLength: 0.16,
    volumeScale: 1,
    outputSamplingRate: 48000,
    outputStereo: false,
  };
}

export const stamp = (frame: number) => {
  const ms = Math.round((frame * 1000) / fps);
  const pad = (n: number, digits = 2) => Math.floor(n).toString().padStart(digits, "0");
  return pad(ms / 3600000) + ":" + pad((ms / 60000) % 60) + ":" + pad((ms / 1000) % 60) + "," + pad(ms % 1000, 3);
};
export function speaker({ edit, m }: Production, s: Shot) {
  if (s.quote === undefined) return { name: "実況", tag: "ルール解説", voice: 10001 };
  const e = m.record.entries[s.quote];
  return {
    name: m.record.cast[e.id].name,
    tag: e.stage === "play" ? "判断時の一言" : e.stage === "interview" ? "個別取材" : "感想戦",
    voice: edit.cast[e.id].voice,
  };
}
export function credits(p: Production) {
  return [
    "ゲーム画面　ボド箱「クアックサルバー」　基本面・薬剤セット1",
    "音声合成　VOICEVOX Nemo　0.26.0",
    "実況・解説　男声1",
    ...p.m.table.ids.map((id) => p.m.record.cast[id].name + "　" + voices[p.edit.cast[id].voice - 10000]),
    ...(p.edit.shots.some((s) => s.effect || (s.music && s.music !== "none"))
      ? ["音楽・効果音　OpenAI Sound（本作のために生成）"]
      : []),
    "書体　Zen Kaku Gothic New / Dela Gothic One / Barlow Condensed",
    "VOICEVOX Nemo　https://voicevox.hiroshiba.jp/nemo/term/",
    "音声の利用条件　https://voicevox.hiroshiba.jp/term/",
    "音声からの機械学習は禁止されています。",
  ];
}
export async function timeline(p: Production, dir: string, engine: SpeechEngine = nemo()) {
  let start = 0;
  let music: Clip["music"] = "none";
  const clips: Clip[] = [],
    kana = ["番号\t開始\t話者\t字幕\t読み指定\tエンジンの読み"],
    srt: string[] = [];
  for (const [i, s] of p.edit.shots.entries()) {
    const { name, voice } = speaker(p, s);
    const input = voiceSettings(s, voice);
    const speech = await prepareSpeech(engine, dir + "/speech", input);
    const lead = Math.round(fps * (s.lead ?? (s.effect || s.chapter ? 0.43 : 0.24)));
    const length = speech.amplitude.length;
    const pause = Math.round(fps * (s.pause ?? (["ledger", "bags", "total"].includes(s.scene) ? 1.14 : 0.46)));
    if (lead < 4 || pause < 10 || !length || !Number.isSafeInteger(lead + pause))
      throw Error("発声の前後に余白をとってください " + (i + 1));
    const frames = lead + length + pause;
    if (s.trail || s.sequence) {
      const count = (s.trail ?? s.sequence)!.length;
      if (length < (count + 0.85) * fps * 0.77) throw Error("早送りが速すぎます " + (i + 1));
    }
    music = s.music ?? music;
    clips.push({ ...s, ...speech, music, start, lead, frames });
    const begin = stamp(start + lead),
      end = stamp(start + lead + length);
    srt.push([i + 1, begin + " --> " + end, (s.quote === undefined ? "" : "【" + name + "】") + s.text].join("\n"));
    const sound = readFileSync(speech.audio + ".kana", "utf8")
      .replaceAll("_", "")
      .replaceAll("'", "");
    kana.push([i + 1, begin, name, s.text, input.text, sound].join("\t"));
    start += frames;
    if ((i + 1) % 25 === 0) console.log("音声", i + 1, "/", p.edit.shots.length, stamp(start));
  }
  for (const [file, data] of [
    ["movie.srt", srt.join("\n\n")],
    ["readings.tsv", kana.join("\n")],
    ["credits.txt", credits(p).join("\n")],
  ])
    writeFileSync(dir + "/" + file, data + "\n", { mode: 0o600 });
  return clips;
}
