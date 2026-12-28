import { quacksDefinition as game } from "../definition.js";
import { defaults, type Chip, type Edition } from "../table.js";
import { beginRound, advance } from "../round.js";
import { fixedRuntime } from "../../../testing/replay.js";
import type { Command, Move, State } from "../types.js";

export function initial(n = 2) {
  return game.createInitialState([..."abcd"].slice(0, n), "a", fixedRuntime(17));
}
export function setup(edition: Edition = 1, tubes = false, simultaneous = false): Command {
  return {
    type: "start",
    settings: {
      first: 0,
      tubes,
      simultaneous,
      books: {
        緑: edition,
        赤: edition,
        青: edition,
        黄: edition,
        紫: edition,
      },
    },
  };
}

/** 境界検査では調合直前の袋や前回の持ち越しを指定し、以後は通常の入力経路で進める。 */
export function round(card = 24, n = 2, prepare?: (s: State) => void, number = 1) {
  const s = initial(n);
  s.board.round = number - 1;
  s.board.settings = structuredClone(defaults);
  s.board.settings.first = (n - ((number - 1) % n)) % n;
  s.deck = [11, 24, card];
  prepare?.(s);
  beginRound(s, () => 0);
  advance(s, () => 0);
  return s;
}
export const view = (s: State, i = 0) => game.getPlayerView(s, s.seats[i].id);
export const options = (s: State, i = 0) => view(s, i).prompt?.options.map((o) => o.key) ?? [];
export function move(s: State, i: number, cmd: Command | string): Move {
  const ticket = view(s, i).ticket!;
  return { ...ticket, ...(typeof cmd === "string" ? ({ type: "choose", choice: cmd } as const) : cmd) };
}
export function play(s: State, i: number, cmd: Command | string, random = () => 0) {
  const id = s.seats[i].id;
  const m = game.parseMove(move(s, i, cmd));
  if (!m || !game.validateMove(s, m, id)) {
    throw new Error(`${i}席・${s.board.round}回・${s.board.phase}で${JSON.stringify(cmd)}は不成立（${options(s, i)}）`);
  }
  return game.applyMove(s, m, id, { random, now: () => 0 });
}
export function pull(s: State, i: number, ...items: Chip[]) {
  for (const chip of items) {
    const bag = s.hidden[i].bag;
    const pos = bag.indexOf(chip);
    if (pos < 0) throw new Error(chip + "がありません");
    s = play(s, i, "draw", () => (pos + 0.5) / bag.length);
  }
  return s;
}

// 停止時の鍋を直接与え、ダイス以降の評価・回収を切り分けて検査する。
export function stopped(prepare: (s: State) => void, n = 2, card = 24, number = 3) {
  const s = round(card, n, undefined, number);
  s.board.phase = "brew";
  s.hidden.forEach((h) => {
    h.step = null;
  });
  s.seats.forEach((p) => {
    p.stopped = "ストップ";
  });
  s.seats[1].origin = 13;
  prepare(s);
  advance(s, () => 0);
  return s;
}

export const passBuy = { type: "buy" as const, items: [] };
