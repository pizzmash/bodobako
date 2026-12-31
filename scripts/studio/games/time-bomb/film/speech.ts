import { readFileSync } from "node:fs";
import { piecePalette, pieceVoices } from "../../../core/film/cast.js";
import { fps, rate } from "../../../core/film/format.js";
import type { Reply } from "../match.js";
import type { Clip, Shot } from "./script.js";

export const shown = (text: string) => text.replace(/[|\n]/g, "");
export const voiceText = (text: string) => shown(text).normalize("NFKC")
  .replace(/BOOM/gi, "ブーム").replace(/AI/g, "エーアイ").replace(/し[〜~ー]ん…?/g, "しーん")
  .replace(/黄(?!色)/g,"きいろ").replaceAll("時空警察","じくうけいさつ").replaceAll("ボマー団","ボマーダン")
  .replaceAll("導線","どうせん").replaceAll("伏せ札","ふせふだ").replaceAll("一手","いって")
  .replaceAll("手札","てふだ").replaceAll("札","ふだ").replaceAll("勝ち","かち")
  .replaceAll("空振り","からぶり").replaceAll("手番","てばん")
  .replace(/(\d+)手目/g, (_, n: string) => (["","いってめ","にてめ","さんてめ","よんてめ","ごてめ"][+n] ?? n+"てめ"))
  .replace(/(\d+)枚/g, (_, n: string) => (["ゼロ","いち","に","さん","よん","ご","ろく","なな","はち","きゅう"][+n] ?? n)+"まい")
  .replace(/[「」『』]/g,"").replace(/…+/g,"、");

export function recipe(s: Shot, mood?: Reply["emotion"]) {
  const v = pieceVoices[s.speaker ?? "NARRATOR"];
  const aside = s.source === "privateComment";
  const up = mood === "surprised" || mood === "happy" || mood === "angry";
  const excited = !s.speaker && /[！!]/.test(s.text);
  return { text: s.reading ?? voiceText(s.text), speaker: v.style,
    speedScale: +(v.speed * (s.speed ?? (aside ? .935 : s.speaker ? .954 : .945))).toFixed(4),
    pitchScale: v.pitch + (aside ? -.018 : excited ? .032 : up ? .013 : 0),
    intonationScale: v.tone * (aside ? .92 : excited ? 1.28 : up ? 1.07 : 1),
    prePhonemeLength: .06, postPhonemeLength: .09, volumeScale: 1, outputSamplingRate: rate, outputStereo: false };
}

export function scope(c: Clip) {
  if (c.speaker === "NARRATOR") return "解説";
  if (c.source === "privateComment") return "本人の本音";
  if (c.source === "review") return "正体公開前";
  if (c.stage === "salon") return "感想戦";
  return c.to ? "→ " + piecePalette[c.to].ja : "→ 全員";
}
const stamp = (f: number) => new Date(Math.round(f * 1000 / fps)).toISOString().slice(11,23).replace(".",",");

export function subtitles(clips: Clip[]) {
  return clips.flatMap(c => c.cues.map(q => {
    const who = c.speaker === "NARRATOR" ? "解説" : piecePalette[c.speaker].ja + " " + scope(c);
    return stamp(c.start+q.begin) + " --> " + stamp(c.start+q.end) + "\n【" + who + "】" + q.lines.join("\n");
  })).map((s,i) => (i+1) + "\n" + s + "\n").join("\n");
}

export function readings(clips: Clip[]) {
  const series=clips.some(c=>c.gameNo);
  return ["カット\t"+(series?"試合\t":"")+"turn\t時刻\t話者\t出典\t字幕\t合成用の読み\t合成結果",
    ...clips.flatMap((c,i) => c.audio ? [[i,...(series?[c.gameNo]:[]),c.turn,stamp(c.start+c.lead),c.speaker,c.source??"解説",shown(c.text),
      c.reading ?? voiceText(c.text), readFileSync(c.audio+".kana","utf8")].join("\t")] : [])].join("\n")+"\n";
}
