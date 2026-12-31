import { timeBombDefinition as game } from "../../../../packages/shared/src/games/time-bomb/definition.js";
import type { TimeBombMove as Move, TimeBombState as State, TimeBombView as View } from "../../../../packages/shared/src/games/time-bomb/types.js";
import { runtime, type Draw } from "../../core/draw.js";

export { game, type Move, type State, type View };
export const roles = { police: "時空警察", bomber: "ボマー団", spy: "スパイ" };
export const wires = { defuse: "解除", silent: "し〜ん…", boom: "BOOM" };

// Worker が決める席順と配札を別々の乱数列にする。基本ルールの設定は卓が確定。
export function start(draw: Draw) {
  const ids = [...draw.entrants];
  const { random } = runtime(draw, "seats");
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const rng = runtime(draw);
  const playerId = ids[0];
  const setup = game.createInitialState(ids, playerId, rng);
  const move = game.parseMove({ type: "deal", matchId: setup.board.matchId, includeSpy: false });
  if (!move || !game.validateMove(setup, move, playerId)) throw Error("配札条件が不正です");
  return { ids, rng, deal: { playerId, move }, state: game.applyMove(setup, move, playerId, rng) };
}

export function cut(s: State, id: string, targetId: unknown, position: unknown) {
  const move = game.parseMove({
    type: "cut", matchId: s.board.matchId, turn: s.board.history.length + 1, targetId, position,
  });
  if (!move || move.type !== "cut" || !game.validateMove(s, move, id))
    throw Error("ほかの席の未切断の位置を指定してください");
  return move;
}

// 本人を含む全員の伏せた導線は位置番号しか渡さない。
export function available(v: View) {
  return Object.fromEntries(v.seats.map(s => [s.id, s.wires.flatMap((w, i) => w === null ? [i + 1] : [])]));
}
