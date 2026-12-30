import { isDeepStrictEqual } from "node:util";
import { replayGame } from "../../../../packages/shared/src/testing/replay.js";
import { digest } from "../../core/digest.js";
import { command, drawSeats, game, runtime, start, type Cast, type Draw, type Move, type State } from "./game.js";

export type Stage = "ready" | "play" | "interview" | "salon";
export interface Decision {
  action?: string;
  say: string;
}
export interface Reply extends Decision {
  id: string;
  stage: Stage;
  turn: number;
  // 見た時点の局面。第1〜8回は、送信までに他席の手が進むことがある。
  seen: number;
  position: number;
  move?: Move;
  digest: string;
}
export interface RecordFile {
  game: "quacks";
  format: 1;
  version: string;
  model: string;
  effort: string;
  draw: Draw;
  cast: Cast;
  entries: Reply[];
}

function requireOk(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}

function checkStage(stage: Stage, input: unknown): asserts input is Decision {
  requireOk(input && typeof input === "object" && !Array.isArray(input), "JSONオブジェクトを1行で送ってください");
  const { action, say } = input as Decision;
  requireOk(
    Object.keys(input).every((k) => k === "say" || (k === "action" && stage === "play")),
    "段階と入力欄を確認してください",
  );
  requireOk(stage !== "play" || (typeof action === "string" && action.length <= 36), "action は1手の文字列です");
  const max = stage === "play" ? 80 : 260;
  requireOk(
    typeof say === "string" && say.trim() && say.length <= max && !/[\p{Cc}]/u.test(say),
    `say に${max}字以内の一言を入れてください`,
  );
}

export function createRecord(cast: Cast, version: string, model: string, effort: string): RecordFile {
  return { game: "quacks", format: 1, version, model, effort, draw: drawSeats(cast), cast, entries: [] };
}

export class Match {
  readonly table;
  readonly positions: State[];
  private readonly open = new Map<string, { turn: number; seen: number }>();
  stage: Stage | "done" = "ready";

  constructor(readonly record: RecordFile) {
    requireOk(
      record.game === "quacks" && record.format === 1 && !record.entries.length,
      "新規記録か検算を指定してください",
    );
    requireOk(
      isDeepStrictEqual(record.draw.entrants, Object.keys(record.cast)) &&
        /^[0-9a-f]{64}$/.test(record.draw.seed) &&
        Number.isSafeInteger(record.draw.epoch),
      "収録条件が不正です",
    );
    this.table = start(record.draw);
    this.positions = [this.state];
    this.ask();
  }

  get state() {
    return this.table.state;
  }
  get turn() {
    return this.record.entries.length + 1;
  }
  get waitingFor() {
    return [...this.open.keys()];
  }
  offer(id: string) {
    const offer = this.open.get(id);
    requireOk(offer, "今は自分の判断ではありません");
    return { ...offer, view: game.getPlayerView(this.positions[offer.seen], id) };
  }

  private ask() {
    for (const seat of this.state.seats) {
      if (this.stage === "play" && !seat.active) continue;
      if (!this.open.has(seat.id)) this.open.set(seat.id, { turn: this.turn, seen: this.positions.length - 1 });
    }
  }

  submit(id: string, turn: number, input: unknown) {
    const stage = this.stage;
    requireOk(stage !== "done", "全員の感想戦は終了しました");
    const { seen, view, turn: expected } = this.offer(id);
    requireOk(turn === expected, "同じ判断を送信済みか、番号が違います");
    checkStage(stage, input);
    let move: Move | undefined;
    if (stage === "play") {
      const next = game.parseMove(command(view, input.action!));
      requireOk(
        next && game.validateMove(this.state, next, id),
        "提示された選択肢や、予算・色・在庫を確認してください",
      );
      this.table.state = game.applyMove(this.state, next, id, this.table.rng);
      this.positions.push(this.state);
      move = next;
    }
    const entry = {
      stage,
      id,
      turn,
      seen,
      position: this.positions.length - 1,
      say: input.say,
      ...(move ? { action: input.action, move } : {}),
    };
    const prev =
      this.record.entries.at(-1)?.digest ??
      digest([this.record.draw, this.record.cast, this.record.version, this.record.model, this.record.effort]);
    this.record.entries.push({ ...entry, digest: digest([prev, entry, this.state]) });
    this.open.delete(id);
    if (stage === "play") {
      if (game.getStatus(this.state) === "finished") this.stage = "interview";
    } else {
      if (this.open.size) return;
      if (stage === "salon") {
        this.stage = "done";
        return;
      }
      this.stage = stage === "ready" ? "play" : "salon";
    }
    this.ask();
  }
}

// 再開時も全員の判断時点、入力、手、局面を先頭から照合する。完了時には shared の再生経路も通す。
export function verify(record: RecordFile) {
  const match = new Match({ ...record, entries: [] });
  for (const [index, entry] of record.entries.entries()) {
    const { id, turn, action, say } = entry;
    match.submit(id, turn, action === undefined ? { say } : { action, say });
    requireOk(isDeepStrictEqual(match.record.entries[index], entry), `回答${index + 1}が一致しません`);
  }
  const steps = record.entries.flatMap((r) => (r.move ? [{ playerId: r.id, move: r.move }] : []));
  const replayed = replayGame(game, { seed: 0, playerIds: match.table.ids, steps }, runtime(record.draw));
  requireOk(isDeepStrictEqual(replayed, match.state), "shared の再生と最終状態が一致しません");
  return match;
}
