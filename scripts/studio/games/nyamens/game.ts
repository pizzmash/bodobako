import { nyaMensDefinition as game } from "../../../../packages/shared/src/games/nyamens/definition.js";
import { shuffleArray } from "../../../../packages/shared/src/games/nyamens/logic.js";
import { NYAMENS_EVENT_NAMES, type NyaMensMove as Move, type NyaMensState as State,
  type NyaMensPlayerView as View } from "../../../../packages/shared/src/games/nyamens/types.js";
import { runtime, type Draw } from "../../core/draw.js";

export { game, NYAMENS_EVENT_NAMES as eventName, type State, type Move, type View };
export const duty = (s: State | View) => s.playerOrder[s.repairDutyIndex];
export const lane = { up: "アップ", down: "ダウン", recycle: "箱" };
export const handCount = (s: State) => s.playerOrder.reduce((n, id) => n + s.hands[id].length, 0);
export const needed = (s: State) => s.okamiActive ? s.playerOrder.length : Math.min(s.diceResult!, handCount(s));

export function start(draw: Draw) {
  const ids = shuffleArray(draw.entrants, runtime(draw, "seats").random);
  const rng = runtime(draw);
  return { ids, rng, state: game.createInitialState(ids, ids[0], rng) };
}

// プレイヤー入力にあるプレイヤー ID を送信者として使わない。
export function valid(s: State, id: string, value: unknown) {
  const move = game.parseMove(value);
  return move && game.validateMove(s, move, id) ? move : null;
}

export function choices(s: State, id: string) {
  const list: Move[] = [];
  const add = (m: Move) => { if (valid(s, id, m)) list.push(m); };
  switch (s.phase) {
    case "role-reveal": add({ type: "role-ready" }); break;
    case "dice-roll": add({ type: "roll-dice" }); break;
    case "draw-cards": add({ type: "draw-card" }); break;
    case "card-selection": add({ type: "confirm-submission" }); break;
    case "repair":
      for (const card of s.revealedCards!)
        for (const destination of ["up","down","recycle"] as const) add({ type: "place-card", card, destination });
      break;
    case "event-tuning":
      for (const replacementCard of s.hands[id])
        for (const trackChoice of ["up","down"] as const) add({ type: "tuning-swap", trackChoice, replacementCard });
      break;
    case "event-shirokuma":
      for (const playerId of s.playerOrder) add({ type: "shirokuma-target", playerId });
      break;
    case "vote":
      for (const target of [...s.playerOrder, "none"]) add({ type: "vote", target });
  }
  return list;
}

// 公開履歴には手札の中身、匿名提出の内訳、投票先、乱数を出さない。
export function notice(before: State, after: State, id: string, move: Move) {
  const box = before.track.recycleBox;
  switch (move.type) {
    case "role-ready": case "vote": case "select-cards": return "";
    case "roll-dice": {
      const roll = after.diceResult;
      const effect = roll !== 6 && roll !== 1 ? "" : box === null ? (before.drawPile.length ? " 追加補充" : " 山札切れ")
        : roll === 6 ? " 箱から" + box + "を回収" : " 箱の" + box + "を焼却";
      return id + " 出目" + roll + effect;
    }
    case "confirm-submission": return "混ぜて公開 " + after.revealedCards?.join("・");
    case "place-card": return id + " " + move.card + "→" + lane[move.destination];
    case "shirokuma-target":
      return id + " がシロクマで " + move.playerId + " を指名 " + (after.revealedCards?.[0] ?? "手札なし");
    case "tuning-swap": return id + " が" + lane[move.trackChoice] + "の" + before.track[move.trackChoice].at(-1)
      + "を" + move.replacementCard + "に交換";
    case "draw-card": return after.drawPile.length === before.drawPile.length ? ""
      : id + " が" + (typeof after.drawnCard === "string" ? NYAMENS_EVENT_NAMES[after.drawnCard] : "数字札") + "を引いた";
  }
}
