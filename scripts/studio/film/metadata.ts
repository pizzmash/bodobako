import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { actors, fps, palette, pieces, isPiece, type Clip } from "./script.js";
import { voices } from "./voice.js";

export function chapters(clips: Clip[]) {
  const last = clips.at(-1)!;
  const entries = clips.flatMap(c => c.chapter || !c.start ? [{ start: c.start, title: c.chapter ?? "オープニング" }] : []);
  return entries.map(({ start, title }, i) => {
    if (/[\r\n]/.test(title)) throw Error("章名に改行を含められません");
    const stop = entries[i+1]?.start ?? last.start + last.frames;
    const seconds = Math.floor(start / fps);
    const time = (seconds >= 3600 ? String(Math.floor(seconds / 3600)) + ":" : "") +
      String(Math.floor(seconds / 60) % 60).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
    return { start, stop, time, title };
  });
}

export function metadata(folder: string, clips: Clip[], contest = clips.some(c => isPiece(c.speaker))) {
  const root = resolve(folder, "..");
  const index = chapters(clips);
  const save = (file: string, body: string) => writeFileSync(file, body + "\n", { mode: 0o600 });
  save(root + "/chapters.txt", index.map(c => c.time + " " + c.title).join("\n"));
  const content = index.map(c => ["[CHAPTER]", "TIMEBASE=1/" + fps, "START=" + c.start,
    "END=" + c.stop, "title=" + c.title.replace(/[\\=;#]/g, "\\$&")].join("\n"));
  save(folder + "/chapters.ffmeta", [";FFMETADATA1", ...content].join("\n"));
  const credit = [
    "ゲーム　ボド箱（Bodobako）／ ヘルパゴス", "",
    "音声合成　VOICEVOX Nemo",
    ...(contest ? pieces : actors).map(id => palette[id].ja + "　VOICEVOX Nemo " + voices[id].name),
    "ナレーション　VOICEVOX Nemo " + voices.NARRATOR.name,
    "https://voicevox.hiroshiba.jp/nemo/",
    "https://voicevox.hiroshiba.jp/nemo/term/",
    "https://voicevox.hiroshiba.jp/term/", "",
    "ゲーム画面・無人島・天候・道具　ボド箱",
    contest ? "色駒のデザインとアニメーション　本作オリジナル" :
      (clips.some(c => c.scene === "harbor" || c.image) ? "キャラクター原画・会話の挿絵" : "キャラクター原画") + "　OpenAI 画像生成",
    "オリジナル音楽・効果音　OpenAI Sound",
    "書体　Zen Kaku Gothic New ／ Dela Gothic One ／ Barlow Condensed（SIL Open Font License 1.1）", "",
    "出演者の発言はAIが生成し、音声は合成しています。",
  ];
  save(root + "/credits.txt", credit.join("\n"));
}

export function mp3(folder: string) {
  execFileSync("ffmpeg", ["-v","error","-y","-i",folder + "/mix.wav","-c:a","libmp3lame",
    "-b:a","192k",folder + "/mix.mp3"]);
}
