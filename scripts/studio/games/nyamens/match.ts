import { isDeepStrictEqual } from "node:util";
import { digest } from "../../core/digest.js";
import { drawFor, type Draw } from "../../core/draw.js";
import type { Cast } from "../../core/room.js";
import { duty, eventName, game, notice, start, valid, type Move, type State } from "./game.js";

export const emotions = ["calm","happy","angry","worried","surprised","sad","confident"] as const;
export const questions = ["今の率直な一言", "一番気になった一手", "信じた人か疑った人", "今だから明かせること", "次ならどうする？"];
export type Stage = "ready" | "play" | "talk" | "select" | "confirm" | "debate" | "vote" | "interview" | "salon";
export interface Decision {
  move?: Move;
  reopen?: boolean;
  publicSpeech?: string;
  privateComment?: string;
  emotion?: typeof emotions[number];
  to?: string[];
  review?: string[];
  more?: boolean;
}
export interface Reply extends Decision { id: string; at: number }
export interface Round {
  stage: Stage;
  phase: State["phase"];
  replies: Reply[];
  messages: string[];
  steps: { playerId: string; move: Move }[];
  digest: string;
}
export interface RecordFile {
  format: 1;
  game: "nyamens";
  version: string;
  model: string;
  effort: string;
  draw: Draw;
  cast: Cast;
  rounds: Round[];
  waiting: Reply[];
}

export function createRecord(cast: Cast, version: string, model: string, effort: string): RecordFile {
  return { format: 1, game: "nyamens", version, model, effort, draw: drawFor(Object.keys(cast), 5, 5),
    cast, rounds: [], waiting: [] };
}

function stageOf(s: State, rounds: Round[]): Stage | "done" {
  const last = rounds.at(-1), previous = rounds.at(-2);
  const more = last?.replies.some(r => r.more);
  switch (s.phase) {
    case "role-reveal": return "ready";
    case "finished":
      if (last?.stage === "salon") return previous?.stage === "salon" ? "done" : "salon";
      return last?.stage === "interview" ? "salon" : "interview";
    case "vote":
      if (last?.stage !== "debate" || previous?.stage !== "debate") return "debate";
      return more && rounds.at(-3)?.stage !== "debate" ? "debate" : "vote";
    case "card-selection":
      if (last?.stage === "select")
        return valid(s, duty(s), { type: "confirm-submission" }) ? "confirm" : "select";
      if (last?.stage === "confirm" && last.replies[0].reopen) return "select";
      return last?.stage !== "talk" || (more && previous?.stage !== "talk") ? "talk" : "select";
    case "event-shirokuma": case "event-tuning":
    case "repair":
      // 匿名の公開直後のみ全員で相談。２枚目以降は当番が続けて配置する。
      return last?.stage === "talk" || (s.phase === "repair" && last?.phase === "repair") ? "play" : "talk";
    default: return "play";
  }
}

function requireThat(test: unknown, message: string): asserts test {
  if (!test) throw Error(message);
}

function validate(s: State, id: string, stage: Stage, raw: unknown): Decision {
  requireThat(raw && typeof raw === "object" && !Array.isArray(raw), "JSONオブジェクトを送ってください");
  const d = raw as Decision;
  const fields = stage === "interview" ? ["review"] : [
    "emotion", ...(stage === "salon" ? [] : ["privateComment"]),
    ...(["ready", "vote"].includes(stage) ? [] : ["publicSpeech", "to"]),
    ...(["debate", "talk"].includes(stage) ? ["more"] : []),
    ...(stage === "confirm" ? ["reopen"] : []),
    ...(["ready","select","confirm","play","vote"].includes(stage) ? ["move"] : []),
  ];
  requireThat(Object.keys(d).every(k => fields.includes(k)), "この段階では使えない項目があります");
  const line = (t: unknown, n: number) => typeof t === "string" && t.trim() && t.length <= n && !/\p{Cc}/u.test(t);
  if (d.publicSpeech !== undefined) requireThat(line(d.publicSpeech, 100), "発言は100字まで");
  if (d.privateComment !== undefined) requireThat(line(d.privateComment, 100), "個別コメントは100字まで");
  if (d.emotion !== undefined) requireThat(emotions.includes(d.emotion), "emotion を確認してください");
  if (d.to !== undefined) requireThat(d.publicSpeech && Array.isArray(d.to) && new Set(d.to).size === d.to.length &&
    d.to.every(t => t !== id && s.playerOrder.includes(t)), "to は発言相手の ID の配列です");
  if (d.more !== undefined) requireThat(typeof d.more === "boolean", "more は真偽値です");
  if (stage === "interview") requireThat(Array.isArray(d.review) && d.review.length === questions.length &&
    d.review.every(a => line(a, 150)), "５問の回答を各150字以内の配列で送ってください");
  if (stage === "confirm" && d.reopen !== undefined) {
    requireThat(d.reopen === true && !d.move && d.publicSpeech, "再相談は reopen:true と全員への発言だけを送ってください");
  } else if (fields.includes("move")) {
    const m = valid(s, id, d.move);
    requireThat(m && isDeepStrictEqual(m, d.move), "提示された合法手を move に入れてください");
    if (stage === "select") requireThat(m.type === "select-cards" && (!s.okamiActive || m.cards.length === 1),
      "選ぶ札を指定してください。オオカミは必ず１枚です");
    if (stage === "confirm") requireThat(m.type === "confirm-submission", "確定または再相談を指定してください");
  }
  return d;
}

export class Match {
  readonly table: ReturnType<typeof start>;
  constructor(readonly record: RecordFile) {
    requireThat(record.game === "nyamens" && record.format === 1 &&
      isDeepStrictEqual(record.draw.entrants, Object.keys(record.cast)) && record.draw.entrants.length === 5,
      "ニャーメンズ５席の記録を指定してください");
    requireThat(!record.rounds.length && !record.waiting.length, "途中再開は verify を使ってください");
    this.table = start(record.draw);
  }
  get state() { return this.table.state; }
  get turn() { return this.record.rounds.length + 1; }
  get stage() { return stageOf(this.state, this.record.rounds); }
  get participants() {
    if (this.stage === "done") return [];
    if (this.stage === "confirm") return [duty(this.state)];
    if (this.stage === "play") return [game.getCurrentPlayerId!(this.state)];
    return this.table.ids;
  }
  get waitingFor() {
    return this.participants.filter(id => !this.record.waiting.some(r => r.id === id));
  }

  submit(id: string, turn: number, raw: unknown, at = Date.now()) {
    const stage = this.stage;
    requireThat(stage !== "done" && turn === this.turn && this.waitingFor.includes(id), "対象外または受付済みです");
    const result = validate(this.state, id, stage, raw);
    this.record.waiting.push({ ...result, id, at });
    if (this.waitingFor.length) return;
    const phase = this.state.phase;
    const replies = this.participants.map(seat => this.record.waiting.find(r => r.id === seat)!);
    const steps: Round["steps"] = [], messages: string[] = [];
    for (const { id: playerId, move } of replies) {
      if (!move) continue;
      const before = this.state;
      requireThat(valid(before, playerId, move), "同時操作が失効しました");
      this.table.state = game.applyMove(before, move, playerId, this.table.rng);
      steps.push({ playerId, move });
      const message = notice(before, this.state, playerId, move);
      if (message) messages.push(message);
      // 補充確認から直接投票に進んでも、待機していたイベントが分かるようにする。
      if (before.repairDutyIndex !== this.state.repairDutyIndex && before.eventQueue.length && this.state.phase !== "finished") {
        const events = [...before.eventQueue].reverse();
        let index = before.repairDutyIndex;
        for (const event of events) {
          index = (index + 1) % before.playerOrder.length;
          const next = before.playerOrder[index];
          const skipped = event === "tuning" && !this.state.hands[next].length;
          messages.push(next + " " + eventName[event] + (skipped ? "（手札なしで免除）" : ""));
          if (!skipped) break;
        }
      }
      if (before.phase !== "vote" && this.state.phase === "vote") messages.push("修理失敗");
    }
    if (stage === "select") messages.push("提出枚数 " + replies.map(r =>
      r.id + " " + this.state.selectedCards[r.id].length).join(" / "));
    this.record.rounds.push({ stage, phase, replies, messages, steps, digest: digest(this.state) });
    this.record.waiting = [];
  }
}

// 一斉送信ごとに再検査する。再開時は受理済みの一部回答も同じ状態に戻す。
export function verify(record: RecordFile, before?: (m: Match) => void) {
  const m = new Match({ ...record, rounds: [], waiting: [] });
  for (const [i, round] of record.rounds.entries()) {
    before?.(m);
    for (const { id, at, ...reply } of round.replies) m.submit(id, i + 1, reply, at);
    requireThat(isDeepStrictEqual(m.record.rounds[i], round), "記録不一致 #" + (i + 1));
  }
  for (const { id, at, ...reply } of record.waiting) m.submit(id, record.rounds.length + 1, reply, at);
  requireThat(isDeepStrictEqual(m.record.waiting, record.waiting), "未確定回答が一致しません");
  return m;
}
