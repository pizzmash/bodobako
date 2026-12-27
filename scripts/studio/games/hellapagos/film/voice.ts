import { existsSync, readFileSync } from "node:fs";
import { prepareSpeech, type SpeechEngine } from "../../../core/film/voice.js";
import { rate } from "../../../core/film/format.js";
import type { Replay } from "../replay.js";
import { actor, captionCues, colorTable, display, fps, isPiece, ja, muzzleTime, resultFrame, sourceText, type Clip, type Shot } from "./script.js";

export const voices = {
  RED: { style: 10007, name: "女声2", speed: 1.29, pitch: .013, tone: 1.11 },
  BLUE: { style: 10000, name: "男声2", speed: 1.16, pitch: -.022, tone: 1.05 },
  YELLOW: { style: 10002, name: "男声3", speed: 1.18, pitch: .046, tone: 1.16 },
  GREEN: { style: 10003, name: "女声4", speed: 1.20, pitch: -.022, tone: .98 },
  PURPLE: { style: 10004, name: "女声3", speed: 1.19, pitch: .028, tone: 1.15 },
  VEGA: { style: 10007, name: "女声2", speed: 1.32, pitch: .014, tone: 1.13 },
  SIRIUS: { style: 10000, name: "男声2", speed: 1.14, pitch: -.024, tone: .99 },
  ALTAIR: { style: 10002, name: "男声3", speed: 1.17, pitch: .052, tone: 1.19 },
  RIGEL: { style: 10003, name: "女声4", speed: 1.19, pitch: -.019, tone: .91 },
  SPICA: { style: 10004, name: "女声3", speed: 1.17, pitch: .026, tone: 1.18 },
  NARRATOR: { style: 10001, name: "男声1", speed: 1.055, pitch: -.005, tone: 1.1 },
};

export function readingFor(text: string) {
  return display(text).replace(/[０-９]/g, n => String.fromCharCode(n.charCodeAt(0) - 0xfee0))
    .replaceAll("ボド箱", "ボドばこ").replaceAll("VOICEVOX Nemo","ボイスボックス、ネモ")
    .replace(/GPT-6\.3-Astra/gi, "ジーピーティー、ろくてんさん、アストラ")
    .replace(/Astra/gi, "アストラ").replace(/[ＡA][ＩI]/g, "エーアイ")
    .replaceAll("伐採", "ばっさい").replaceAll("水汲み", "みずくみ").replaceAll("船あさり", "ふねあさり")
    .replaceAll("黒玉", "くろだま").replaceAll("白玉", "しろだま").replaceAll("毒ヘビ", "どくへび")
    .replaceAll("Anti-venom", "解毒剤").replaceAll("手札", "てふだ").replaceAll("山札", "やまふだ")
    .replace(/黄(?![色金昏緑土])/g, "きいろ").replaceAll("切り札", "きりふだ").replaceAll("札", "ふだ")
    .replaceAll("トタン板", "トタンいた").replaceAll("食料", "しょくりょう")
    .replaceAll("明後日", "あさって").replaceAll("丁か半か", "ちょうか、はんか")
    .replaceAll("一足遅", "ひとあしおそ").replaceAll("気が合", "きがあ").replaceAll("大食い", "おおぐい")
    .replace(/(得た|増やした|集めた|使った|渡した|足りない)分/g, "$1ぶん")
    .replace(/(\d+)日目/g, (_, n: string) => (["", "いちにち", "ふつか", "みっか", "よっか", "いつか",
      "むいか", "なのか", "ようか", "ここのか", "とおか", "じゅういちにち", "じゅうににち"][+n] || n + "日") + "め")
    .replace(/[「」『』]/g, "").replace(/[！!]{2,}/g, "！").replace(/…+/g, "、");
}

export function recipe(shot: Shot, speaker: Clip["speaker"]) {
  const v = voices[speaker];
  const privateLine = shot.source === "privateComment";
  const energetic = shot.mood === "happy" || shot.mood === "surprised" || shot.mood === "angry";
  return { text: shot.reading || readingFor(shot.text), speaker: v.style,
    speedScale: v.speed * (privateLine ? .96 : 1),
    pitchScale: v.pitch + (privateLine ? -.018 : energetic ? .014 : 0),
    intonationScale: v.tone * (privateLine ? .93 : energetic ? 1.08 : 1),
    prePhonemeLength: .06, postPhonemeLength: .09, volumeScale: 1,
    outputSamplingRate: rate, outputStereo: false };
}

export async function timeline(replay: Replay, edit: Shot[], engine: SpeechEngine, cache = ".studio/voice") {
  const clips: Clip[] = [];
  let cursor = 0;
  function prepare(shot: Shot, speaker: Clip["speaker"]) {
    if (!shot.text) return { audio: "", amplitude: [] as number[] };
    return prepareSpeech(engine, cache, recipe(shot, speaker));
  }
  for (const [i, shot] of edit.entries()) {
    const speaker = sourceText(replay, shot) ?? "NARRATOR";
    const mood = shot.mood ?? (shot.source ? replay.timeline[shot.event].reply?.emotion : undefined);
    const { audio, amplitude } = await prepare({ ...shot, mood }, speaker);
    let second: Clip["second"];
    if (shot.together !== undefined) {
      const other = actor(shot.partner!);
      const voice = await prepare({ ...shot, mood }, other);
      second = { speaker: other, audio: voice.audio };
      voice.amplitude.forEach((a, j) => { amplitude[j] = Math.max(a, amplitude[j] ?? 0); });
    }
    const lead = shot.narrateAt==="result" ? resultFrame(replay,shot) :
      shot.narrateAt!==undefined ? Math.ceil(shot.narrateAt*fps) :
      shot.effect === "report" ? Math.round((muzzleTime + .3) * fps) :
      shot.transition ? 12 : colorTable(replay.ids) && shot.scene==="aside" && !shot.effect && shot.source==="privateComment" ? 10 :
      shot.effect && shot.effect !== "none" ? 8 : 3;
    const pause = shot.pause ?? (shot.source === "privateComment" ? .39 : shot.source ? .24 : .31);
    if (!Number.isFinite(pause) || pause < 0 || !Number.isFinite(shot.hold ?? 0) || (shot.hold ?? 0) < 0)
      throw Error("カットの長さが不正です " + i);
    const frames = Math.max(Math.round((shot.hold ?? 0) * fps), lead + amplitude.length + Math.round(pause * fps));
    if (shot.flipAt !== undefined && frames / fps < shot.flipAt + .8)
      throw Error("譲渡後の札の表示時間が足りません " + i);
    if (shot.highlights?.length && frames / fps < shot.highlights.at(-1)!.at + .5)
      throw Error("強調する手札の表示時間が足りません " + i);
    if (shot.chooseAt !== undefined) {
      if (frames < resultFrame(replay,shot) + fps/2) throw Error("選択の結果を表示する時間が足りません " + i);
    }
    clips.push({ ...shot, mood, speaker, start: cursor, frames, lead, voiceFrames: amplitude.length, amplitude,
      audio, second, music: shot.music ?? clips.at(-1)?.music ?? "island" });
    cursor += frames;
    if ((i + 1) % 10 === 0) console.log(`音声 ${i + 1}/${edit.length}  ${(cursor / fps).toFixed(1)} 秒`);
  }
  return clips;
}

function timecode(frame: number) {
  return new Date(Math.round(frame * 1000 / fps)).toISOString().slice(11, 23).replace(".", ",");
}

export function readings(clips: Clip[]) {
  const rows = clips.flatMap((c, i) => {
    if (!c.audio) return [];
    return (c.second ? [c, c.second] : [c]).map(({ speaker, audio }, k) => {
      const path = audio + ".kana";
      return [i, k ? c.together : c.event, timecode(c.start + c.lead), speaker, c.source ?? "narration", display(c.text),
        recipe(c, speaker).text, existsSync(path) ? readFileSync(path, "utf8") : ""].join("\t");
    });
  });
  return ["カット\tイベント\t時刻\t話者\t出典\t字幕\t音声入力\tエンジンの読み", ...rows].join("\n") + "\n";
}

export function srt(clips: Clip[]) {
  const cues = clips.flatMap(c => captionCues(c).map(range=>({c,range})));
  return cues.map(({c, range}, i) => {
    const begin = c.start + range.begin;
    const end = c.start + range.end;
    const lines=range.lines;
    if(c.to && c.speaker!=="NARRATOR"){
      const from=ja(c.speaker)+(c.second?"・"+ja(c.second.speaker):"");
      const to=c.to.length?c.to.map(ja).join("・"):"全員";
      lines[0]="【"+from+"→"+to+"】"+lines[0];
    } else if (isPiece(c.speaker) && (c.source === "privateComment" || c.source === "review")) {
      const scope = c.source === "privateComment" ? "心の声" : "振り返り";
      lines[0] = "【" + ja(c.speaker) + "・" + scope + "】" + lines[0];
    }
    return [i + 1, timecode(begin) + " --> " + timecode(end), ...lines].join("\n") + "\n";
  }).join("\n");
}
