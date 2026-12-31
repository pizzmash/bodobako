import assert from "node:assert/strict";
import { digest } from "../../../core/digest.js";
import type { SpeechEngine } from "../../../core/film/voice.js";
import { recording } from "../../../record.js";
import { buildReplay, type Replay } from "../replay.js";
import { coverage, timeline, type Clip, type Shot } from "./script.js";

// １試合版は従来の配列。２試合版は再戦のフォルダーに置き、最初の収録は読み取り専用で使う。
export type Edit = Shot[] | { firstRecording: string; first: Shot[]; second: Shot[] };

export function program(name: string, current: Replay, edit: Edit, load = recording) {
  if (Array.isArray(edit)) return [{ name, replay: current, shots: edit }];
  const { firstRecording, first, second } = edit;
  assert(typeof firstRecording === "string" && /^[\w-]+$/.test(firstRecording) && firstRecording !== name,
    "１戦目には別の収録名を指定してください");
  assert(Array.isArray(first) && first.length && Array.isArray(second) && second.length, "両方の台本が必要です");
  const source = load(firstRecording);
  assert(source.game === "time-bomb", "１戦目がタイムボムではありません");
  const previous = buildReplay(source);
  assert.deepEqual(previous.names, current.names, "同じ５席を指定してください");
  assert.notEqual(previous.checks.final, current.checks.final, "同じ試合が重複しています");
  return [
    { name: firstRecording, replay: previous, shots: first },
    { name, replay: current, shots: second },
  ];
}

export type Program = ReturnType<typeof program>;
export const recordHash = (games: Program) => digest(games.length === 1 ? games[0].replay : games.map(g => g.replay));

export function validate(games: Program) {
  let base = 0;
  const checks = games.map(({ replay, shots, name }) => {
    const result = coverage(replay, shots);
    const cuts = result.cuts.map(i => i + base);
    base += shots.length;
    return { name, ...result, cuts };
  });
  return checks.length === 1 ? checks[0] : { games: checks };
}

export async function compile(games: Program, engine: SpeechEngine, cache?: string) {
  const clips: Clip[] = [];
  for (const [i, { replay, shots }] of games.entries()) {
    const last = clips.at(-1);
    const offset = last ? last.start + last.frames : 0;
    for (const clip of await timeline(replay, shots, engine, cache)) {
      if (games.length > 1) clip.gameNo = i === 0 ? 1 : 2;
      clip.start += offset;
      clips.push(clip);
    }
  }
  return clips;
}
