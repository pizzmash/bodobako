import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { inspectMedia } from "../../../core/film/inspect.js";
import type { Replay } from "../replay.js";
import { actor, captionCues, sourceText, type Clip } from "./script.js";
import { srt } from "./voice.js";

export { alignment, checkChapters } from "../../../core/film/inspect.js";

// Paint.text は上下中央が基準。カードを回したり拡大したりした後の画面座標に戻す。
export function labelBounds(m: Record<"a"|"b"|"c"|"d"|"e"|"f",number>, x: number, y: number, width: number, size: number) {
  const cx=m.a*(x+width/2)+m.c*y+m.e, cy=m.b*(x+width/2)+m.d*y+m.f;
  const dx=(Math.abs(m.a)*width+Math.abs(m.c)*size)/2, dy=(Math.abs(m.b)*width+Math.abs(m.d)*size)/2;
  const px=size*Math.min(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d));
  return {left:cx-dx,right:cx+dx,top:cy-dy,bottom:cy+dy,px};
}

export function checkTimeline(replay: Replay, clips: Clip[], subtitles: string) {
  let cursor = 0;
  assert(clips.length > 0, "台本が空です");
  for (const [i, c] of clips.entries()) {
    assert.equal(sourceText(replay, c) ?? "NARRATOR", c.speaker, "話者の不一致 " + i);
    assert.equal(c.together !== undefined, !!c.second, "同時発言の音声数 " + i);
    if (c.second) assert.equal(c.second.speaker, actor(c.partner!), "二人目の不一致 " + i);
    assert(c.frames > 0 && c.start === cursor, "タイムラインに隙間か重なりがあります " + i);
    assert(c.lead + c.voiceFrames <= c.frames && c.voiceFrames === c.amplitude.length, "発話位置の不一致 " + i);
    assert.equal(!!c.text, c.voiceFrames > 0, "字幕と発話の長さが不一致 " + i);
    assert.equal(!!c.text, !!c.audio, "台詞の音声がありません " + i);
    cursor += c.frames;
  }
  assert.equal(subtitles, srt(clips), "SRT と音声の開始・終了位置が一致しません");
  return cursor;
}

export function inspect(replay: Replay, clips: Clip[], folder: string) {
  const frames = checkTimeline(replay, clips, readFileSync(folder + "/subtitles.srt", "utf8"));
  return inspectMedia(clips, frames, clips.flatMap(captionCues).length, folder);
}
