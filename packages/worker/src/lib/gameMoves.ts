import type { GameDefinition, GameSync, Player } from "@bodobako/shared";

/** 接続中のプレイヤー、CPU、CPUの代替手に同じ入力検証を適用する。 */
export function parsePlayerMove<S, M, V>(
  def: GameDefinition<S, M, V>, state: S, seatId: string, raw: unknown,
): { ok: true; move: M } | { ok: false; message: string } {
  const move = def.parseMove(raw);
  if (move === null) return { ok: false, message: "無効な手です" };
  if (!def.validateMove(state, move, seatId)) {
    return { ok: false, message: def.getMoveError?.(state, move, seatId) ?? "無効な手です" };
  }
  return { ok: true, move };
}

/** 再実行時に古い局面の手を適用しない。手の内容や視界は保存しない。 */
export interface CpuProgress {
  moves: number;
  pending?: GameSync & { seatId: string; at: number };
}

export function cpuSeatLimit(def: GameDefinition | undefined, players: Player[]) {
  if (!def?.cpu) return undefined;
  const { maxSeats } = def.cpu;
  if (!Number.isSafeInteger(maxSeats) || maxSeats < 1) return undefined;
  if (def.maxPlayers === null) return maxSeats;
  const humans = players.filter((p) => p.kind !== "cpu").length;
  return Math.max(0, Math.min(maxSeats, def.maxPlayers - humans));
}

/** 公開盤面では getPlayerView が内部状態そのものを返すこともある。 */
function cpuView<S, M, V>(def: GameDefinition<S, M, V>, state: S, seatId: string) {
  return structuredClone(def.getPlayerView(state, seatId));
}

export class CpuMoveLimitError extends Error {}

export function nextCpuSeat<S, M, V>(def: GameDefinition<S, M, V>, state: S, players: Player[], moves: number) {
  const cpu = def.cpu;
  if (!cpu) throw new Error("CPU未登録");
  const seat = players.find((p) => p.kind === "cpu" && cpu.canAct(cpuView(def, state, p.id), p.id));
  // 人間の入力だけで終局できるなら続行する。実行できない手のための alarm は作らない。
  const limit = cpu.maxMovesPerGame ?? 512;
  if (seat && (!Number.isSafeInteger(limit) || moves >= limit)) throw new CpuMoveLimitError();
  return seat?.id;
}

/** 配札やダイスの Math.random とは独立した [0, 1) の乱数。 */
function cpuRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

export function chooseCpuMove<S, M, V>(def: GameDefinition<S, M, V>, state: S, seatId: string) {
  const cpu = def.cpu;
  if (!cpu) throw new Error("CPU未登録");

  // 不正な入力も例外も同じ扱い。候補や例外本文には非公開情報が含まれ得る。
  function validate(raw: unknown) {
    const result = parsePlayerMove(def, state, seatId, raw);
    if (!result.ok) throw new Error("CPUの違反手");
    return result.move;
  }

  try {
    return validate(cpu.chooseMove(cpuView(def, state, seatId), seatId, cpuRandom));
  } catch {
    if (!cpu.fallback) throw new Error("CPUの手を選択できません");
    return validate(cpu.fallback(cpuView(def, state, seatId), seatId));
  }
}
