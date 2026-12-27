import { createHmac, randomBytes } from "node:crypto";
import { hellapagosDefinition as game } from "../../../../packages/shared/src/games/hellapagos/definition.js";
import { hellapagosCards } from "../../../../packages/shared/src/games/hellapagos/cards.js";
import { active, living, pending } from "../../../../packages/shared/src/games/hellapagos/common.js";
import { hellapagosOptions } from "../../../../packages/shared/src/games/hellapagos/options.js";
import { shuffle } from "../../../../packages/shared/src/games/hellapagos/state.js";
import { actions, type HellapagosCommand, type HellapagosMove, type HellapagosState,
  type HellapagosView } from "../../../../packages/shared/src/games/hellapagos/types.js";
import type { GameRuntime } from "../../../../packages/shared/src/types/game.js";

export { game, living, pending };
export type State = HellapagosState;
export type Move = HellapagosMove;
export type View = HellapagosView;

export interface Draw {
  seed: string;
  epoch: number;
  entrants: string[];
}

export function newDraw(entrants: string[]): Draw {
  if (entrants.some(id => !/^[A-Z][A-Z0-9_]{0,19}$/.test(id)) ||
      new Set(entrants).size !== entrants.length || entrants.length < game.minPlayers ||
      entrants.length > game.maxPlayers!) throw Error("参加者を確認してください");
  return { seed: randomBytes(32).toString("hex"), epoch: Date.now(), entrants };
}

// 順番決めとゲームに別の列を使う。シードは対戦中の View には載せない。
export function runtime(draw: Draw, stream = "game"): GameRuntime {
  let n = 0, time = draw.epoch;
  return {
    random: () => createHmac("sha256", Buffer.from(draw.seed, "hex"))
      .update(stream + "/" + n++).digest().readUIntBE(0, 6) / 2 ** 48,
    now: () => time++,
  };
}

export function start(draw: Draw) {
  const ids = shuffle([...draw.entrants], runtime(draw, "seats").random);
  const rng = runtime(draw);
  return { ids, rng, state: game.createInitialState(ids, ids[0], rng) };
}

export function valid(s: State, id: string, command: unknown): Move | null {
  if (!s.board.seats.some(p => p.id === id) || game.getStatus(s) !== "playing") return null;
  const move = game.parseMove(command);
  return move && game.validateMove(s, move, id) ? move : null;
}

// テキストから手に変換。送信者・対戦・局面はクライアントに指定させない。
export function parseAction(s: State, id: string, input: string): Move | null {
  const b = s.board;
  const index = (name: string) => b.seats.findIndex(p => p.id === name);
  const [type, arg, ...args] = input.trim().split(/\s+/);
  const number = (x: string) => /^\d+$/.test(x) ? Number(x) : NaN;
  const check = (c: unknown) => valid(s, id, { match: b.match, step: b.step, ...c as object });
  switch (type) {
    case "advance": case "concede": case "help": case "takeHit": case "acceptVenom":
      return arg === undefined ? check({ type }) : null;
    case "fish": case "search": case "water":
      return arg === undefined ? check({ type: "act", action: type, extra: 0 }) : null;
    case "chop":
      return !args.length ? check({ type: "act", action: type, extra: number(arg) }) : null;
    case "vote": case "decide":
      return !args.length ? check({ type, target: index(arg) }) : null;
    case "give": return check({ type, target: index(arg), keys: args.map(number) });
    case "trade": return check({ type, target: index(arg), requested: number(args[0]), keys: args.slice(1).map(number) });
    case "accept": return check({ type, id: number(arg), keys: args.map(number) });
    case "dismiss": case "closePeek":
      return !args.length ? check({ type, id: number(arg) }) : null;
    case "use": {
      const [mode, ...names] = args;
      const action = actions.find(a => a === names.at(-1));
      if (action) names.pop();
      return check({ type, key: number(arg), mode, targets: names.map(index), ...(action && { action }) });
    }
    default: return null;
  }
}

function* subsets(values: number[], length: number, from = 0): Generator<number[]> {
  if (length === 0) yield [];
  else for (let i = from; i <= values.length - length; i++)
    for (const rest of subsets(values, length - 1, i + 1)) yield [values[i], ...rest];
}

// 譲渡・交換は全ての手札部分集合の列挙を避け、検証済みの相手・組数・選択元で表す。
export function legal(s: State, id: string) {
  const v = game.getPlayerView(s, id);
  const { board: b, me, hand, trades } = v;
  const name = (i: number) => b.seats[i].id;
  const choices: string[] = [];
  const add = (text: string) => {
    if (parseAction(s, id, text)) choices.push(text);
  };
  const transfers: { keys: number[]; give: string[]; trade: Record<string, number>; accept: Record<number, number> } =
    { keys: [], give: [], trade: {}, accept: {} };
  if (me < 0 || b.outcome || b.seats[me].death) return { choices, transfers };
  for (const simple of ["advance", "help", "concede", "acceptVenom", "takeHit",
    "water", "fish", "search", ...Array.from({length: 6}, (_, i) => "chop " + i)]) add(simple);
  for (const { id: target } of b.seats) {
    add("vote " + target);
    add("decide " + target);
  }
  for (const card of hand) {
    for (const { mode, min, count, targets } of hellapagosOptions(v, card)) {
      for (let n = min; n <= count; n++) {
        for (const group of subsets(targets, n)) {
          const prefix = ["use", card.key, mode, ...group.map(name)].join(" ");
          if (card.kind === "pendulum") for (const a of actions) add(prefix + " " + a);
          else add(prefix);
        }
      }
    }
  }
  for (const peek of v.peeks) add("closePeek " + peek.id);
  for (const t of trades) add("dismiss " + t.id);
  if (!b.interrupt && active(b, me) && hand.length) {
    transfers.keys = hand.map(c => c.key);
    for (const i of living(b)) {
      const key = hand[0].key;
      if (parseAction(s, id, `give ${name(i)} ${key}`)) transfers.give.push(name(i));
      if (parseAction(s, id, `trade ${name(i)} 1 ${key}`)) transfers.trade[name(i)] = v.counts[i];
    }
    for (const t of trades) {
      const offer = transfers.keys.slice(0, t.requested);
      if (parseAction(s, id, `accept ${t.id} ${offer.join(" ")}`)) transfers.accept[t.id] = t.requested;
    }
  }
  return { choices, transfers };
}

export function cardText({ key, kind }: View["hand"][number]) {
  const c = hellapagosCards[kind];
  return `${key} ${kind} ${c.name}（${c.effect}）`;
}

export const changesPhase = (m: HellapagosCommand) =>
  !["use", "give", "trade", "dismiss", "accept", "closePeek", "help"].includes(m.type);
