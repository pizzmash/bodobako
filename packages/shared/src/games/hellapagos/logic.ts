import type { GameRuntime } from "../../types/game.js";
import { act, nextTurn, resolveSnake, revealWeather } from "./actions.js";
import { active, pending } from "./common.js";
import { transfer, playCard } from "./effects.js";
import { consume, eliminate, keyOf, note } from "./state.js";
import { advanceSurvival, castVote, concede, revisit } from "./survival.js";
import type { HellapagosMove, HellapagosState } from "./types.js";

export function applyMove(
  state: HellapagosState,
  m: HellapagosMove,
  player: string,
  runtime?: GameRuntime,
): HellapagosState {
  const random = runtime?.random ?? Math.random;
  const s = structuredClone(state);
  const b = s.board;
  const i = b.seats.findIndex((p) => p.id === player);
  switch (m.type) {
    case "advance":
      if (b.phase === "dawn") revealWeather(s);
      else if (b.phase === "rest") {
        b.turns.shift();
        nextTurn(s);
      } else advanceSurvival(s, random);
      break;
    case "act":
      act(s, i, m.action, m.extra, random);
      break;
    case "decide":
    case "vote":
      castVote(s, i, m.target);
      break;
    case "concede":
      concede(s, i, random);
      break;
    case "help":
      b.asked = true;
      note(b, i, "助けを求めています！");
      break;
    case "use":
      playCard(s, i, m, random);
      revisit(s, state.board, random);
      break;
    case "takeHit":
      if (b.interrupt?.type === "snake") resolveSnake(s, false);
      else if (b.interrupt?.type === "shot") {
        eliminate(s, [i], "射撃", b.interrupt.by, random);
        b.interrupt = null;
        b.step++;
        if (b.turns[0] === i) nextTurn(s);
        else b.turns = b.turns.filter((n) => active(b, n));
        revisit(s, state.board, random);
      }
      break;
    case "acceptVenom": {
      if (b.interrupt?.type !== "snake") break;
      const owner = b.interrupt.offeredBy!;
      consume(s, owner, keyOf(s, owner, "venom"));
      resolveSnake(s, true);
      break;
    }
    case "give":
      transfer(s, i, m.target, m.keys);
      break;
    case "trade":
      s.trades.push({ id: s.nextKey++, from: i, to: m.target, keys: m.keys, requested: m.requested });
      break;
    case "accept": {
      const trade = s.trades.find((t) => t.id === m.id)!;
      transfer(s, trade.from, i, trade.keys);
      transfer(s, i, trade.from, m.keys);
      break;
    }
    case "dismiss":
      s.trades = s.trades.filter((t) => t.id !== m.id);
      break;
    case "closePeek":
      s.peeks[i] = s.peeks[i].filter((p) => p.id !== m.id);
      break;
  }
  return s;
}

export function getCurrentPlayerId({ board }: Pick<HellapagosState, "board">) {
  if (!board.interrupt && (board.phase === "vote" || board.phase === "confirm")) return "";
  const [i] = pending(board);
  return board.seats[i]?.id ?? "";
}

export function getRanking({ board: b }: HellapagosState) {
  const escaped = b.outcome?.escaped;
  if (!escaped?.length) return null;
  return [
    ...escaped.map((i) => b.seats[i].id),
    ...b.seats.flatMap((p, i) => (escaped.includes(i) ? [] : [p.id])),
  ];
}
