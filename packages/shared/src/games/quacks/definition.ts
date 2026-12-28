import type { GameDefinition, GameLogEntry, GameRuntime } from "../../types/game.js";
import { brewAction } from "./brew.js";
import { getPlayerView, moveError, parseMove } from "./moves.js";
import { rankings } from "./public.js";
import { advance, beginRound, initialStock, isParticipant, newHidden, newSeat, refresh } from "./round.js";
import { defaults, fortuneNames, phases } from "./table.js";
import { resolveTask } from "./tasks.js";
import type { Move, State, View } from "./types.js";

export function createInitialState(ids: string[], hostId = ids[0], runtime?: GameRuntime): State {
  if (ids.length < 2 || ids.length > 4 || new Set(ids).size !== ids.length || !ids.includes(hostId)) {
    throw new Error("2〜4人の異なる参加者が必要です");
  }
  const state: State = {
    board: {
      matchId: runtime ? `replay-${runtime.now()}` : crypto.randomUUID(),
      hostId,
      settings: structuredClone(defaults),
      first: 0,
      round: 0,
      phase: "setup",
      card: 0,
      signal: 0,
      stock: initialStock(ids.length),
      rubies: 20 - ids.length,
      events: [],
      history: [],
    },
    seats: ids.map(newSeat),
    hidden: ids.map(newHidden),
    deck: [],
    queue: [],
  };
  refresh(state);
  return state;
}

export function applyMove(state: State, m: Move, playerId: string, runtime?: GameRuntime): State {
  const random = runtime?.random ?? Math.random;
  // 過去の局面と公開イベントは追記のみ。対戦途中の可変データだけ複製する。
  const { history, events, ...board } = state.board;
  const s: State = structuredClone({ ...state, board: { ...board, history: [], events: [] } });
  s.board.history = [...history];
  s.board.events = [...events];
  const p = s.seats.find((seat) => seat.id === playerId)!;
  const h = s.hidden[p.index];
  h.decision++;
  if (m.type === "start") {
    s.board.settings = structuredClone(m.settings);
    s.deck = fortuneNames.slice(1).map((_, i) => i + 1);
    for (let i = s.deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [s.deck[i], s.deck[j]] = [s.deck[j], s.deck[i]];
    }
    beginRound(s, random);
  } else if (isParticipant(s, p)) {
    if (m.type === "choose") h.submitted = { type: m.type, choice: m.choice };
    if (m.type === "reds") h.submitted = { type: m.type, indices: [...m.indices], double: m.double };
  } else if (h.step && m.type === "choose") brewAction(s, p, m.choice, random);
  else resolveTask(s, m, random);
  advance(s, random);
  return s;
}

function logs(view: View, from = 0): GameLogEntry[] {
  return view.board.events
    .slice(Math.max(from, view.board.events.length - 50))
    .reverse()
    .map(([round, phase, i, message]) => ({
      playerId: view.seats[i].id,
      tag: `R${round}・${phases[phase]}`,
      message,
    }));
}

export const quacksDefinition: GameDefinition<State, Move, View> = {
  id: "quacks",
  name: "クアックサルバー",
  description: "薬袋から材料を引いて鍋で調合。白が多すぎるとバースト！ 材料を買い足し、9回の調合で一番の薬師を目指そう",
  minPlayers: 2,
  maxPlayers: 4,
  roomOptions: { showReconnectingSeats: true, unrankedOnForfeit: true, requireRematchRequests: true },
  createInitialState,
  parseMove,
  validateMove: (s, m, id) => !moveError(s, m, id),
  getMoveError: moveError,
  applyMove,
  getPlayerView,
  getStatus: (s) => (s.board.phase === "finished" ? "finished" : "playing"),
  getCurrentPlayerId: (s) => {
    const active = s.seats.filter((p) => p.active);
    return active.length === 1 ? active[0].id : "";
  },
  getRanking: (s) => (s.board.phase === "finished" ? rankings(s.seats).map((r) => r.seat.id) : null),
  getResult: (s) => {
    const ranks = rankings(s.seats);
    return {
      ranking: ranks.map((r) => r.seat.id),
      winners: ranks.filter((r) => r.rank === 1).map((r) => r.seat.id),
      reason: ranks[1].rank === 1 ? "共同勝利" : "勝利",
    };
  },
  getLogHistory: (view) => logs(view),
  getLogEntries: (a, b) => (a.board.matchId === b.board.matchId ? logs(b, a.board.events.length) : []),
};
