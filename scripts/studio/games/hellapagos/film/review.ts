import { readFileSync, writeFileSync } from "node:fs";
import type { Replay } from "../replay.js";
import { display, fps, ja, palette, sourceText, type Clip } from "./script.js";
import { recipe } from "./voice.js";

export function writeDesk(replay: Replay, clips: Clip[], folder: string) {
  // 完成 MP4 と編集者専用リプレイを同じフォルダーから参照する。公開用の JSON は作らない。
  const rows = clips.map((clip, id) => {
    const role = sourceText(replay, clip);
    const event = replay.timeline[clip.event];
    const line = clip.source === "review" ? event.reply?.review?.[clip.reviewIndex ?? 0] :
      clip.source ? event.reply?.[clip.source] : undefined;
    const who = role ? palette[role] : { ja: "ナレーション", color: "#ffd477" };
    const scope = clip.source === "review" ? "個別取材" :
      clip.source === "privateComment" ? "本人の本音" :
      event.stage === "salon" && clip.source ? "感想戦" : clip.source ? "公開発言" : "解説";
    const second = clip.second && palette[clip.second.speaker].ja;
    const other = clip.together !== undefined ? replay.timeline[clip.together].reply?.publicSpeech : undefined;
    const quoteAt = (clip.echo ?? clip.statement)?.event;
    const speech = quoteAt !== undefined ? replay.timeline[quoteAt] : undefined;
    const quote = speech?.id ? [line,ja(speech.id)+"の公開発言　"+speech.reply?.publicSpeech].filter(Boolean).join("\n") :
      second ? who.ja + "　" + line + "\n" + second + "　" + other : line;
    const related = clip.together ?? quoteAt ?? clip.change?.event;
    const to=clip.to?"　"+(clip.to.length?clip.to.map(ja).join("・"):"全員")+"へ":"";
    return { id, event: clip.event, from: clip.start / fps, end: (clip.start + clip.frames) / fps,
      chapter: clip.chapter, name: second ? who.ja + "・" + second : who.ja, color: who.color,
      scope:scope+to+(clip.simultaneous?"（同時提出）":""),
      quote, related: related !== clip.event ? related : undefined,
      stage: event.stage, day: replay.positions[event.position].state.board.day, text: display(clip.text),
      reading: recipe(clip, clip.speaker).text, track: clip.music, effect: clip.effect, scene: clip.scene };
  });
  const template = readFileSync("scripts/studio/games/hellapagos/film/review.html", "utf8");
  // 台詞中の終了タグや置換パターンをブラウザや String.replace に解釈させない。
  const payload = JSON.stringify(rows).replaceAll("<", "\\u003c");
  writeFileSync(folder + "/review.html", template.replace("FILM_CUTS", () => payload), { mode: 0o600 });
}
