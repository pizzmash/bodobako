import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { changesPhase, game, living, newDraw, parseAction, pending, start, valid,
  type Draw, type Move, type State } from "./game.js";

export type Stage = "ready" | "talk" | "play" | "interview" | "salon";
export type Cast = Record<string, { name: string; profile: string }>;
export const questions = ["振り返り", "最も信用した人", "最も疑った人", "印象に残った場面", "後悔", "次の一戦"] as const;
export const emotions = ["calm", "happy", "angry", "worried", "surprised", "sad", "confident"] as const;

export interface Decision {
  publicSpeech?: string;
  privateComment?: string;
  emotion?: typeof emotions[number];
  action?: string;
  trust?: Record<string, number>;
  more?: boolean;
  review?: string[];
  ruleCheck?: string;
}
export interface Reply extends Decision { id: string; at: number }
export interface Step { playerId: string; move: Move }
export interface Round {
  stage: Stage;
  step: number;
  asked: boolean;
  replies: Reply[];
  moves: Step[];
  messages: string[];
  deferred: string[];
  digest: string;
}
export interface RecordFile {
  format: 1;
  game: "hellapagos";
  version: string;
  model: string;
  effort: string;
  draw: Draw;
  cast: Cast;
  rounds: Round[];
  waiting: Reply[];
}

export function createRecord(cast: Cast, version: string, model: string, effort: string): RecordFile {
  return { format: 1, game: "hellapagos", version, model, effort,
    draw: newDraw(Object.keys(cast)), cast, rounds: [], waiting: [] };
}

export const digest = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex");

export function restore(record: RecordFile) {
  if (record.format !== 1 || record.game !== "hellapagos") throw Error("未対応の記録です");
  const table = start(record.draw);
  for (const [i, r] of record.rounds.entries()) {
    for (const { playerId, move } of r.moves) {
      if (!valid(table.state, playerId, move)) throw Error(`${i + 1} 回目の操作が不正です`);
      table.state = game.applyMove(table.state, move, playerId, table.rng);
    }
    if (digest(table.state) !== r.digest) throw Error(`${i + 1} 回目で状態が一致しません`);
  }
  return table;
}

export function stageOf(s: State, rounds: Round[]): Stage | "done" {
  const b = s.board, last = rounds.at(-1);
  if (!last) return "ready";
  if (b.outcome) {
    if (last.stage === "salon") {
      if (rounds.at(-3)?.stage === "salon" || !last.replies.some(r => r.publicSpeech)) return "done";
      return "salon";
    }
    return last.stage === "interview" ? "salon" : "interview";
  }
  const open = b.interrupt ? b.interrupt.type === "snake" :
    ["discuss", "individual", "rescue", "vote", "camp"].includes(b.phase) ||
    (b.phase === "act" && b.turns.length === living(b).filter(i => b.seats[i].recoverDay === null).length) ||
    (b.phase === "dusk" && (b.skies.at(-1) === "storm" || b.rafts >= living(b).length));
  const same = (r?: Round) => r?.step === b.step && r.asked === b.asked;
  if (open && (!same(last) || (last.stage === "talk" && !same(rounds.at(-2)) && last.replies.some(r => r.more)))) {
    return "talk";
  }
  return "play";
}

export function participants(state: State, stage: Stage | "done") {
  const b = state.board;
  if (stage === "done") return [];
  if (stage === "ready" || b.outcome) return b.seats.map(p => p.id);
  const onlyTarget = b.interrupt?.type === "shot" || (!b.interrupt && b.phase === "rest");
  return (onlyTarget ? pending(b) : living(b)).map(i => b.seats[i].id);
}

function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}

export function checkDecision(state: State, id: string, stage: Stage, value: unknown): Decision {
  check(value && typeof value === "object" && !Array.isArray(value), "回答はJSONオブジェクト");
  const d = value as Decision;
  const keys = {
    ready: ["ruleCheck"],
    talk: ["publicSpeech", "privateComment", "emotion", "trust", "more"],
    play: ["publicSpeech", "privateComment", "emotion", "trust", "action"],
    interview: ["review"],
    salon: ["publicSpeech", "emotion"],
  };
  check(Object.keys(d).every(k => keys[stage].includes(k)), "この段階で使えないフィールドです");
  const sentence = (v: unknown, n: number) => typeof v === "string" && v.length <= n && !!v.trim() && !/[\p{Cc}]/u.test(v);
  if (stage === "ready") check(sentence(d.ruleCheck, 300), "勝利条件を短く説明してください");
  if (stage === "interview") check(Array.isArray(d.review) && d.review.length === questions.length &&
    d.review.every(x => sentence(x, 200)), "6問への回答を順に文字列の配列で送ってください");
  if (d.emotion !== undefined) check(emotions.includes(d.emotion), "emotion が不正です");
  if (d.more !== undefined) check(typeof d.more === "boolean", "more は真偽値です");
  if (d.publicSpeech !== undefined) check(sentence(d.publicSpeech, stage === "salon" ? 160 : 100), "公開発言の長さが不正です");
  if (d.privateComment !== undefined) check(sentence(d.privateComment, 100), "非公開コメントの長さが不正です");
  if (d.trust !== undefined) {
    check(d.trust && typeof d.trust === "object" && !Array.isArray(d.trust), "trust の形式が不正です");
    for (const [p, n] of Object.entries(d.trust))
      check(p !== id && state.board.seats.some(s => s.id === p) && Number.isInteger(n) && n >= 0 && n <= 100,
        "trust は他席ごとに0〜100の整数です");
  }
  if (stage === "play") {
    const required = pending(state.board).some(i => state.board.seats[i].id === id);
    if (required || d.action !== undefined)
      check(sentence(d.action, 512) && parseAction(state, id, d.action!), "合法な action を1つ選んでください");
  }
  return d;
}

export class Match {
  readonly table: ReturnType<typeof start>;
  constructor(readonly record: RecordFile) {
    this.table = restore(record);
  }
  get state() { return this.table.state; }
  get stage() { return stageOf(this.state, this.record.rounds); }
  get turn() { return this.record.rounds.length + 1; }
  get waitingFor() {
    return participants(this.state, this.stage).filter(id => !this.record.waiting.some(r => r.id === id));
  }

  submit(id: string, turn: number, value: unknown, at = Date.now()) {
    const stage = this.stage;
    check(stage !== "done" && turn === this.turn && this.waitingFor.includes(id), "受付済みか、対象外の局面です");
    const d = checkDecision(this.state, id, stage, value);
    this.record.waiting.push({ ...d, id, at });
    if (!this.waitingFor.length) this.settle(stage);
  }

  private settle(stage: Stage) {
    const { ids, rng } = this.table;
    const b = this.state.board;
    // 同じ局面への申し出を席順に処理。応答速度で優先順位が変わらない。
    const order = [...ids.slice(b.leader), ...ids.slice(0, b.leader)];
    const replies = this.record.waiting.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const moves: Step[] = [], deferred: string[] = [], messages: string[] = [];
    const entries = replies.flatMap(r => r.action
      ? [{ playerId: r.id, move: parseAction(this.state, r.id, r.action)! }] : []);
    const interrupt = entries.some(e => !changesPhase(e.move));
    for (const { playerId, move } of entries) {
      // 札や救援の申し出があれば、進行・投票・断念は新しい View で当人に聞き直す。
      if ((interrupt && changesPhase(move)) || !valid(this.state, playerId, move)) {
        deferred.push(playerId);
        continue;
      }
      const previous = this.state.board.log[0]?.seq ?? 0;
      this.table.state = game.applyMove(this.state, move, playerId, rng);
      for (const e of this.state.board.log.filter(e => e.seq > previous).reverse())
        messages.push(e.playerId + " " + e.message);
      moves.push({ playerId, move });
    }
    this.record.rounds.push({ stage, step: b.step, asked: b.asked, replies, moves, messages, deferred, digest: digest(this.state) });
    this.record.waiting = [];
  }
}

// 応答の記録から進行自体も照合する。手だけの再適用では拾えない欠落を検出。
export function verify(record: RecordFile) {
  const m = new Match({ ...record, rounds: [], waiting: [] });
  for (const [i, r] of record.rounds.entries()) {
    for (const { id, at, ...decision } of r.replies) m.submit(id, i + 1, decision, at);
    check(isDeepStrictEqual(m.record.rounds[i], r), `記録不一致 #${i + 1}`);
  }
  for (const { id, at, ...d } of record.waiting) m.submit(id, record.rounds.length + 1, d, at);
  check(isDeepStrictEqual(m.record.waiting, record.waiting), "未確定の応答が一致しません");
  return m;
}
