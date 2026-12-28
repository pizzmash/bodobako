import type { GameDefinition, GameLogEntry } from "../../types/game.js";
import { applyMove, createInitialState, getPlayerView, getRanking, parseMove, validateMove } from "./logic.js";
import type { TimeBombMove, TimeBombState, TimeBombView } from "./types.js";

const wireNames = { defuse: "解除", boom: "BOOM", silent: "し〜ん…" };

function logs(view: TimeBombView, from = 0): GameLogEntry[] {
  return view.board.history.slice(from).reverse().map(cut => ({
    playerId: cut.cutterId,
    tag: `R${cut.round}・${cut.roundTurn}手目`,
    message: `${view.seats.findIndex(s => s.id === cut.targetId) + 1}番席の${cut.position}番を切断　${wireNames[cut.wire]}`,
  }));
}

export const timeBombDefinition: GameDefinition<TimeBombState, TimeBombMove, TimeBombView> = {
  id: "time-bomb",
  name: "タイムボム",
  description: "陣営を隠して相談し、誰かの導線を1本切ろう。時空警察は完全解除を、ボマー団は爆発を狙う正体隠匿ゲーム",
  minPlayers: 3,
  maxPlayers: 8,
  createInitialState,
  parseMove,
  validateMove,
  applyMove,
  getPlayerView,
  getRanking,
  getStatus: ({ board }) => board.outcome ? "finished" : "playing",
  getCurrentPlayerId: ({ board }) => board.phase === "setup" ? board.hostId : board.cutterId ?? "",
  getResult: state => ({
    ranking: getRanking(state),
    winners: state.board.outcome!.winners,
    reason: state.board.outcome!.reason,
  }),
  getLogHistory: view => logs(view),
  getLogEntries: (before, after) => before.board.matchId === after.board.matchId
    ? logs(after, before.board.history.length) : [],
};
