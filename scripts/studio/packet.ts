import { game, legal } from "./game.js";
import type { Match } from "./match.js";

export function packet(m: Match, id: string) {
  if (!m.waitingFor.includes(id)) throw Error("受付対象外です");
  return { turn: m.turn, stage: m.stage, view: game.getPlayerView(m.state, id), legal: legal(m.state, id) };
}
