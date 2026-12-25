import { expect } from "vitest";
import { createInitialState, keyOf } from "../state.js";
import { getHellapagosView, living, pending } from "../common.js";
import { hellapagosDefinition as game } from "../definition.js";
import type { HellapagosKind } from "../cards.js";
import type {
  HellapagosAction,
  HellapagosCommand,
  HellapagosMode,
  HellapagosMove,
  HellapagosState,
} from "../types.js";

export function table(n = 4, ...hands: HellapagosKind[][]) {
  const ids = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
  let s = createInitialState(ids);
  s.board.leader = 0;
  s.weather = [2, 3, 1, 2, 0, 1, "storm", 3, 2, 0, 1, 0];
  if (hands.length) {
    s.deck.push(...s.hands.flat());
    s.hands = ids.map((_, i) =>
      (hands[i] ?? []).map((kind) => {
        const index = s.deck.findIndex((c) => c.kind === kind);
        if (index === -1) throw new Error(kind);
        return { ...s.deck.splice(index, 1)[0], key: s.nextKey++ };
      }),
    );
  }
  function view(i: number) {
    return getHellapagosView(s, ids[i]);
  }
  function move(cmd: HellapagosCommand): HellapagosMove {
    return { match: s.board.match, step: s.board.step, ...cmd };
  }
  function send(i: number, cmd: HellapagosCommand) {
    const m = move(cmd);
    expect(game.validateMove(s, m, ids[i]), JSON.stringify({ phase: s.board.phase, i, cmd })).toBe(true);
    s = game.applyMove(s, m, ids[i]);
    invariants(s);
  }
  function use(
    i: number,
    kind: HellapagosKind,
    mode: HellapagosMode = "play",
    targets: number[] = [],
    action?: HellapagosAction,
  ) {
    send(i, { type: "use", mode, key: keyOf(s, i, kind), targets, action });
  }
  function advance() {
    send(pending(s.board)[0], { type: "advance" });
  }
  function vote(...targets: number[]) {
    targets.forEach((target, i) => send(i, { type: "vote", target }));
  }
  function ration(water: number, food: number) {
    s.weather.shift();
    Object.assign(s.board, { water, food, phase: "camp", skies: [2] });
    advance();
  }
  function act(i: number, action: HellapagosAction, extra = 0) {
    send(i, { type: "act", action, extra });
  }
  return {
    get s() {
      return s;
    },
    get b() {
      return s.board;
    },
    view,
    send,
    advance,
    act,
    vote,
    move,
    ration,
    use,
    valid: (i: number, cmd: HellapagosCommand) => game.validateMove(s, move(cmd), ids[i]),
    reload() {
      s = JSON.parse(JSON.stringify(s));
    },
    dusk(water: number, food: number, rafts: number, storm = true) {
      s.weather.shift();
      Object.assign(s.board, {
        water,
        food,
        rafts,
        phase: "dusk",
        voyage: true,
        skies: [storm ? "storm" : 2],
      });
    },
  };
}

function invariants(s: HellapagosState) {
  const b = s.board;
  const cards = [...s.hands.flat(), ...s.gear.flat(), ...s.deck, ...s.discard];
  expect(cards).toHaveLength(54);
  expect(new Set(cards.map((c) => c.serial)).size).toBe(54);
  expect(b.skies.length + s.weather.length).toBe(12);
  expect([b.water, b.food].every((n) => n >= 0 && n <= 36)).toBe(true);
  expect(b.wood >= 0 && b.wood < 6 && b.rafts <= 12).toBe(true);
  if (living(b).length) expect(b.seats[b.leader].death).toBeNull();
  if (!b.outcome) expect(pending(b).length).toBeGreaterThan(0);
  b.seats.forEach((p, i) => {
    if (p.death) expect([...s.hands[i], ...s.gear[i]]).toEqual([]);
  });
}
