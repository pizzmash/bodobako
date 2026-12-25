import type { GameDefinition } from "../../types/game.js";
import { getHellapagosView } from "./common.js";
import { applyMove, getCurrentPlayerId, getRanking } from "./logic.js";
import { createInitialState } from "./state.js";
import type { HellapagosMove, HellapagosState, HellapagosView } from "./types.js";
import { parseMove, validateMove } from "./validation.js";

export const hellapagosDefinition: GameDefinition<HellapagosState, HellapagosMove, HellapagosView> = {
  id: "hellapagos",
  name: "ヘルパゴス",
  description: "嵐が来る前に、いかだで無人島を脱出しよう。限られた水と食料をめぐるサバイバル交渉ゲーム",
  minPlayers: 3,
  maxPlayers: 12,
  createInitialState,
  parseMove,
  validateMove,
  applyMove,
  getCurrentPlayerId,
  getRanking,
  getStatus: (s) => (s.board.outcome ? "finished" : "playing"),
  getPlayerView: getHellapagosView,
  getResult: (s) => ({
    ranking: getRanking(s),
    reason: s.board.outcome!.reason,
    winners: s.board.outcome!.escaped.map((i) => s.board.seats[i].id),
  }),
  getLogHistory: (view) => view.board.log,
  getLogEntries: (before, after) =>
    before.board.match === after.board.match
      ? after.board.log.filter((e) => e.seq > (before.board.log[0]?.seq ?? 0))
      : [],
};
