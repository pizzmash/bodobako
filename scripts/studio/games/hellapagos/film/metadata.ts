import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { actors, palette, pieces, isPiece, type Clip } from "./script.js";
import { voices } from "./voice.js";

export function writeCredits(folder: string, clips: Clip[], contest = clips.some(c => isPiece(c.speaker))) {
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
  writeFileSync(resolve(folder, "../credits.txt"), credit.join("\n") + "\n", { mode: 0o600 });
}
