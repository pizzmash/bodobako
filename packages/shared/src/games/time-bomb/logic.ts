import type { GameRuntime } from "../../types/game.js";
import type { Outcome, Role, TimeBombMove, TimeBombState, TimeBombView, Wire } from "./types.js";

// 余り札も含む、混ぜる前の枚数。スパイを加えた場合もこの組み合わせは変えない。
const roleCounts: Record<number, [number, number]> = {
  3: [2, 2], 4: [3, 2], 5: [3, 2], 6: [4, 2], 7: [5, 3], 8: [5, 3],
};

function deckFor(n: number, includeSpy: boolean): TimeBombView["deck"] {
  const [police, bomber] = roleCounts[n];
  return {
    roles: { police, bomber, spy: includeSpy ? 1 : 0 },
    wires: { defuse: n, boom: 1, silent: 4 * n - 1 },
  };
}

function shuffle<T>(cards: T[], random = Math.random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function createInitialState(ids: string[], hostId = ids[0], runtime?: GameRuntime): TimeBombState {
  if (ids.length < 3 || ids.length > 8 || new Set(ids).size !== ids.length ||
      ids.some(id => !id) || !ids.includes(hostId)) {
    throw new Error("タイムボムはホストを含む3〜8人の異なるプレイヤーで遊べます");
  }
  // Worker で抽選済みの席順を固定する。再戦時には設定の確定も含めて前の手を無効にする。
  return {
    board: {
      matchId: runtime ? `replay-${runtime.now()}` : crypto.randomUUID(),
      hostId, phase: "setup", includeSpy: false, round: 0, cutsThisRound: 0,
      cutterId: null, defused: 0, history: [], outcome: null,
    },
    seats: ids.map(id => ({ id, role: null, wires: [] })),
  };
}

export function parseMove(raw: unknown): TimeBombMove | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.matchId !== "string" || !m.matchId) return null;
  if (m.type === "deal" && Object.keys(m).length === 3 && typeof m.includeSpy === "boolean") {
    return { type: m.type, matchId: m.matchId, includeSpy: m.includeSpy };
  }
  if (m.type === "cut" && Object.keys(m).length === 5 &&
      typeof m.targetId === "string" && m.targetId &&
      typeof m.turn === "number" && Number.isSafeInteger(m.turn) && m.turn >= 1 &&
      typeof m.position === "number" && Number.isInteger(m.position) && m.position >= 1 && m.position <= 5) {
    return { type: m.type, matchId: m.matchId, targetId: m.targetId, turn: m.turn, position: m.position };
  }
  return null;
}

export function validateMove({ board, seats }: TimeBombState, move: TimeBombMove, playerId: string) {
  if (move.matchId !== board.matchId) return false;
  if (move.type === "deal") return board.phase === "setup" && playerId === board.hostId;
  if (board.phase !== "playing" || board.cutterId !== playerId || playerId === move.targetId ||
      move.turn !== board.history.length + 1 || !Number.isInteger(move.position)) return false;
  const target = seats.find(seat => seat.id === move.targetId);
  return target?.wires[move.position - 1]?.cut === false;
}

function dealWires(state: TimeBombState, pool: Wire[], runtime?: GameRuntime) {
  shuffle(pool, runtime?.random);
  const size = pool.length / state.seats.length;
  state.seats.forEach((seat, i) => {
    seat.wires = pool.slice(i * size, (i + 1) * size).map(kind => ({ kind, cut: false }));
  });
  state.board.round++;
  state.board.cutsThisRound = 0;
}

function decide({ board, seats }: TimeBombState, wire: Wire): Outcome | null {
  const win = (reason: Outcome["reason"], faction: Role): Outcome => ({
    reason, faction, winners: seats.filter(s => s.role === faction).map(s => s.id),
  });
  if (wire === "boom") return win("爆発", "bomber");
  if (board.defused === seats.length) return win("完全解除", "police");
  if (board.round === 4 && board.cutsThisRound === seats.length) {
    return win("時間切れ", seats.some(s => s.role === "spy") ? "spy" : "bomber");
  }
  return null;
}

export function applyMove(
  state: TimeBombState, move: TimeBombMove, playerId: string, runtime?: GameRuntime,
): TimeBombState {
  if (!validateMove(state, move, playerId)) return state;
  const next = structuredClone(state);
  const { board, seats } = next;
  if (move.type === "deal") {
    const { roles, wires } = deckFor(seats.length, move.includeSpy);
    const cards = shuffle<Role>([
      ...Array<Role>(roles.police).fill("police"),
      ...Array<Role>(roles.bomber).fill("bomber"),
      ...Array<Role>(roles.spy).fill("spy"),
    ], runtime?.random);
    seats.forEach((seat, i) => { seat.role = cards[i]; });
    board.includeSpy = move.includeSpy;
    board.phase = "playing";
    board.cutterId = seats[0].id;
    dealWires(next, [
      ...Array<Wire>(wires.defuse).fill("defuse"), "boom", ...Array<Wire>(wires.silent).fill("silent"),
    ], runtime);
    return next;
  }

  const { position, targetId, turn } = move;
  const target = seats.find(s => s.id === targetId)!;
  const wire = target.wires[position - 1];
  wire.cut = true;
  board.cutsThisRound++;
  board.history.push({
    turn, round: board.round, roundTurn: board.cutsThisRound,
    cutterId: playerId, targetId, position, wire: wire.kind,
  });
  if (wire.kind === "defuse") board.defused++;
  board.outcome = decide(next, wire.kind);
  if (board.outcome) {
    board.phase = "finished";
    board.cutterId = null;
    return next;
  }

  board.cutterId = targetId;
  if (board.cutsThisRound === seats.length) {
    const uncut = seats.flatMap(s => s.wires.filter(w => !w.cut).map(w => w.kind));
    dealWires(next, uncut, runtime);
  }
  return next;
}

export function getRanking({ board, seats }: TimeBombState) {
  const winners = board.outcome?.winners;
  if (!winners?.length) return null;
  return [...winners, ...seats.filter(s => !winners.includes(s.id)).map(s => s.id)];
}

export function getPlayerView({ board, seats }: TimeBombState, playerId: string): TimeBombView {
  const me = seats.find(s => s.id === playerId);
  const counts = { defuse: 0, boom: 0, silent: 0 };
  for (const wire of me?.wires ?? []) {
    if (!wire.cut) counts[wire.kind]++;
  }
  return {
    board,
    deck: deckFor(seats.length, board.includeSpy),
    seats: seats.map(({ id, role, wires }) => ({
      id,
      role: id === playerId || board.outcome ? role : null,
      wires: wires.map(w => w.cut ? w.kind : null),
    })),
    myCounts: me?.role ? counts : null,
  };
}
