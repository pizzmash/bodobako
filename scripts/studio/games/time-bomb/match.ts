import { isDeepStrictEqual } from "node:util";
import { digest } from "../../core/digest.js";
import { drawFor, type Draw } from "../../core/draw.js";
import type { Cast } from "../../core/room.js";
import { cut, game, start, type Move } from "./game.js";

export const emotions = ["calm", "happy", "angry", "worried", "surprised", "sad", "confident"] as const;
export const questions = [
  "ほかの4人の正体、どう予想する？",
  "勝負が動いたと感じた瞬間は？",
  "今ならみんなに明かせることは？",
];
export type Stage = "talk" | "respond" | "choose" | "answer" | "interview" | "salon";
interface Decision {
  publicSpeech?: string;
  privateComment?: string;
  emotion?: typeof emotions[number];
  to?: string;
  ask?: true;
  targetId?: string;
  position?: number;
  review?: string[];
}
export interface Reply extends Decision { id: string; at: number }
export interface Round {
  stage: Stage;
  replies: Reply[];
  step?: { playerId: string; move: Move };
  digest: string;
}
export interface RecordFile {
  format: 1; game: "time-bomb"; version: string; model: string; effort: string;
  cast: Cast; draw: Draw; rounds: Round[]; waiting: Reply[];
}

function check(test: unknown, message: string): asserts test {
  if (!test) throw Error(message);
}

export function createRecord(cast: Cast, version: string, model: string, effort: string): RecordFile {
  return { format: 1, game: "time-bomb", version, model, effort, cast, draw: drawFor(Object.keys(cast), 5, 5),
    rounds: [], waiting: [] };
}

const line = (v: unknown, length: number) => typeof v === "string" && v.trim().length > 0 &&
  v.length <= length && !/\p{Cc}/u.test(v);

function validate(m: Match, stage: Stage, id: string, input: unknown) {
  check(input && typeof input === "object" && !Array.isArray(input), "JSONオブジェクトを送ってください");
  const d = input as Decision;
  const fields = stage === "interview" ? ["review"] : [
    "publicSpeech", "to", "emotion",
    ...(stage === "salon" ? [] : ["privateComment"]),
    ...(stage === "choose" ? ["ask", "targetId", "position"] : []),
  ];
  check(Object.keys(d).every(k => fields.includes(k)), "この段階で使えない項目があります");
  if (d.publicSpeech !== undefined) check(line(d.publicSpeech, 80), "発言は80字以内です");
  if (d.privateComment !== undefined) check(line(d.privateComment, 80), "個別コメントは80字以内です");
  if (d.emotion !== undefined) check(emotions.includes(d.emotion), "emotion を確認してください");
  if (d.to !== undefined) check(d.publicSpeech && id !== d.to && m.table.ids.includes(d.to), "発言の宛先は別の席のIDです");
  if (stage === "interview") check(Array.isArray(d.review) && d.review.length === questions.length &&
    d.review.every(a => line(a, 120)), "3問の答えを各120字以内の配列で送ってください");
  if (stage === "choose") {
    if (d.ask !== undefined) {
      check(d.ask === true && m.canAsk && d.to && d.publicSpeech && d.targetId === undefined &&
        d.position === undefined, "質問は1手に1回。ask:true と to と publicSpeech を送ってください");
    } else {
      cut(m.state, id, d.targetId, d.position);
    }
  }
  return d;
}

export class Match {
  readonly table: ReturnType<typeof start>;
  constructor(readonly record: RecordFile) {
    check(record.game === "time-bomb" && record.format === 1 && record.draw.entrants.length === 5 &&
      isDeepStrictEqual(record.draw.entrants, Object.keys(record.cast)), "タイムボム5席の記録を指定してください");
    check(!record.rounds.length && !record.waiting.length, "途中再開は verify を使ってください");
    this.table = start(record.draw);
  }
  get state() { return this.table.state; }
  get turn() { return this.record.rounds.length + 1; }
  get last() { return this.record.rounds.at(-1); }
  get canAsk() { return this.last?.stage !== "answer"; }
  get stage(): Stage | "done" {
    const last = this.last;
    if (this.state.board.outcome) {
      if (last?.stage === "salon") return this.record.rounds.at(-2)?.stage === "salon" ? "done" : "salon";
      return last?.stage === "interview" ? "salon" : "interview";
    }
    if (!last || last.step) return "talk";
    if (last.stage === "talk" && !this.state.board.cutsThisRound) return "respond";
    if (last.stage === "choose") return "answer";
    return "choose";
  }
  get participants() {
    switch (this.stage) {
      case "done": return [];
      case "choose": return [this.state.board.cutterId!];
      case "answer": return [this.last!.replies[0].to!];
      default: return this.table.ids;
    }
  }
  get waitingFor() {
    return this.participants.filter(id => !this.record.waiting.some(r => r.id === id));
  }
  submit(id: string, turn: number, input: unknown, at = Date.now()) {
    const stage = this.stage;
    check(stage !== "done" && turn === this.turn && this.waitingFor.includes(id), "対象外または受付済みです");
    const d = validate(this, stage, id, input);
    const step = stage === "choose" && !d.ask
      ? { playerId: id, move: cut(this.state, id, d.targetId, d.position) } : undefined;
    this.record.waiting.push({ ...d, id, at });
    if (this.waitingFor.length) return;
    const replies = this.participants.map(seat => this.record.waiting.find(r => r.id === seat)!);
    if (step) this.table.state = game.applyMove(this.state, step.move, id, this.table.rng);
    this.record.rounds.push({ stage, replies, ...(step && { step }), digest: digest(this.state) });
    this.record.waiting = [];
  }
}

export function verify(record: RecordFile, before?: (match: Match) => void) {
  const m = new Match({ ...record, rounds: [], waiting: [] });
  for (const [i, round] of record.rounds.entries()) {
    before?.(m);
    for (const { id, at, ...d } of round.replies) m.submit(id, i + 1, d, at);
    check(isDeepStrictEqual(m.record.rounds[i], round), "記録不一致 #" + (i + 1));
  }
  for (const { id, at, ...d } of record.waiting) m.submit(id, record.rounds.length + 1, d, at);
  check(m.record.rounds.length === record.rounds.length && isDeepStrictEqual(m.record.waiting, record.waiting),
    "未確定回答が一致しません");
  return m;
}
