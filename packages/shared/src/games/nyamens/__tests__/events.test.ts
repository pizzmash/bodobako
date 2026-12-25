import { describe, expect, it } from "vitest";
import { fixedRuntime } from "../../../testing/replay.js";
import { nyaMensDefinition as game } from "../definition.js";
import { enterEventTurn } from "../logic.js";
import type { NyaMensMove, NyaMensState } from "../types.js";

function drawState(overrides: Partial<NyaMensState> = {}): NyaMensState {
  return {
    ...game.createInitialState(["a", "b", "c", "d"], "a", fixedRuntime(1)),
    phase: "draw-cards",
    hands: { a: [1, 2, 3], b: [5, 6, 7, 8], c: [9, 10, 11, 12], d: [13, 14, 15, 16] },
    track: { up: [4], down: [30], recycleBox: null },
    drawQueue: ["a"],
    drawPile: ["shirokuma", "okami", 17, "tuning", 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29],
    ...overrides,
  };
}

// 各手の間で保存・復元し、通常の入力検証を通す。
function play(initial: NyaMensState) {
  let state = initial;
  const runtime = fixedRuntime(2);
  return {
    get state() { return state; },
    act(id: string, move: NyaMensMove) {
      const restored = JSON.parse(JSON.stringify(state));
      const parsed = game.parseMove(move);
      if (!parsed) throw new Error(move.type + " を解析できません");
      expect(game.validateMove(restored, parsed, id), id + " " + move.type).toBe(true);
      state = game.applyMove(restored, parsed, id, runtime);
    },
    draw(ids: string) {
      for (const id of ids) this.act(id, { type: "draw-card" });
    },
  };
}

function repairWolf(turn: ReturnType<typeof play>) {
  expect(turn.state).toMatchObject({ phase: "card-selection", repairDutyIndex: 1, okamiActive: true });
  for (const [id, card] of Object.entries({ a: 17, b: 5, c: 9, d: 13 })) {
    turn.act(id, { type: "select-cards", cards: [card] });
  }
  expect(game.validateMove(turn.state, { type: "confirm-submission" }, "a")).toBe(false);
  turn.act("b", { type: "confirm-submission" });
  for (const card of [5, 9, 13, 17]) turn.act("b", { type: "place-card", card, destination: "up" });
}

describe("イベントは後から出た順に1人1枚、毎回補充する", () => {
  it.each([1, 6])("箱が空で出目%iなら、手札が満タンでもイベントの後に数字札を1枚引く", roll => {
    const initial = drawState({
      phase: "dice-roll", repairDutyIndex: 1, drawQueue: [],
      hands: { a: [1, 2, 3, 17], b: [5, 6, 7, 8], c: [9, 10, 11, 12], d: [13, 14, 15, 16] },
      drawPile: ["okami", "shirokuma", 18, 19],
    });
    const runtime = { ...fixedRuntime(1), random: () => (roll - 1) / 6 };
    const turn = play(game.applyMove(initial, { type: "roll-dice" }, "b", runtime));
    turn.draw("bb");
    expect(turn.state.drawQueue).toEqual(["b"]);
    expect(turn.state.hands.b).toEqual(initial.hands.b);
    turn.draw("bb");
    expect(turn.state.hands.b).toEqual([5, 6, 7, 8, 18]);
    expect(turn.state).toMatchObject({
      phase: "event-shirokuma", repairDutyIndex: 2, eventQueue: ["okami"], drawPile: [19],
    });
  });

  it("補充で増えたチューニングが先に入り、Bのオオカミ → Cの交換 → Dの指名 → Aの通常手番になる", () => {
    const turn = play(drawState());
    turn.draw("aa");
    const view = game.getPlayerView(turn.state, "b");
    expect(view.eventQueue).toEqual(["okami", "shirokuma"]);
    // 保存データは以前と同じく引いた順。表示処理で反転しない。
    expect(turn.state.eventQueue).toEqual(["shirokuma", "okami"]);
    turn.draw("aa"); // 数字札を引いて確認
    repairWolf(turn);
    expect(turn.state).toMatchObject({
      phase: "draw-cards", repairDutyIndex: 1, drawQueue: ["a", "b", "c", "d"], eventQueue: ["shirokuma"],
    });
    turn.draw("a");
    expect(game.getPlayerView(turn.state, "a").eventQueue).toEqual(["tuning", "shirokuma"]);
    turn.draw("abcdd");
    expect(turn.state).toMatchObject({ phase: "event-tuning", repairDutyIndex: 2 });
    turn.act("c", { type: "tuning-swap", trackChoice: "up", replacementCard: 20 });
    expect(turn.state.track.up.at(-1)).toBe(20);
    expect(turn.state.hands.c).toContain(17);
    expect(turn.state).toMatchObject({ phase: "event-shirokuma", repairDutyIndex: 3, eventQueue: [] });
    const target = { type: "shirokuma-target", playerId: "a" } as const;
    expect(game.validateMove(turn.state, target, "c")).toBe(false);
    turn.act("d", target);
    expect(turn.state.revealedCards).toHaveLength(1);
    turn.act("d", { type: "place-card", card: turn.state.revealedCards![0], destination: "down" });
    expect(turn.state).toMatchObject({ phase: "draw-cards", drawQueue: ["a"] });
    turn.draw("aa");
    expect(turn.state).toMatchObject({ phase: "dice-roll", repairDutyIndex: 0, eventTurnActive: false });
  });

  it("オオカミが連続しても1枚ごとに補充して当番を進める", () => {
    const turn = play(drawState({ drawPile: ["okami", "okami", 17, 18, 19, 20, 21] }));
    turn.draw("aaaa");
    repairWolf(turn);
    expect(turn.state).toMatchObject({ phase: "draw-cards", eventQueue: ["okami"] });
    turn.draw("abcdd");
    expect(turn.state).toMatchObject({
      phase: "card-selection", repairDutyIndex: 2, okamiActive: true, selectedCards: {}, eventQueue: [],
    });
  });

  it("オオカミで選択解除はできても、複数枚の選択、代わりの提出、人数不足の確定はできない", () => {
    const state = enterEventTurn(drawState({ eventQueue: ["okami"] }));
    const choose = (cards: number[]) => game.validateMove(state, { type: "select-cards", cards }, "a");
    expect(choose([])).toBe(true);
    expect(choose([1])).toBe(true);
    expect(choose([1, 2])).toBe(false);
    expect(choose([5])).toBe(false);
    expect(game.validateMove(state, { type: "confirm-submission" }, "b")).toBe(false);
  });
});

describe("山札が尽きた後のイベント", () => {
  const exhausted = drawState({
    drawPile: [], drawQueue: [], hands: { a: [1], b: [], c: [9], d: [13] },
  });

  it("当番が手札0枚ならチューニングを飛ばし、残ったイベントを次の当番が処理する", () => {
    const next = enterEventTurn({ ...exhausted, eventQueue: ["shirokuma", "tuning"] });
    expect(next).toMatchObject({ phase: "event-shirokuma", repairDutyIndex: 2, eventQueue: [], votes: null });
    expect(next.track).toEqual(exhausted.track);
    expect(next.hands).toEqual(exhausted.hands);
  });

  it("オオカミで1人でも0枚なら全員の提出を待ち続けず投票に移る", () => {
    const next = enterEventTurn({ ...exhausted, eventQueue: ["okami"] });
    expect(next).toMatchObject({ phase: "vote", votes: {}, okamiActive: false });
    expect(next.hands).toEqual(exhausted.hands);
  });

  it("シロクマは自分も指名でき、0枚の人を選んだら残りのイベントを打ち切る", () => {
    const turn = play(enterEventTurn({ ...exhausted, eventQueue: ["okami", "shirokuma"] }));
    expect(game.validateMove(turn.state, { type: "shirokuma-target", playerId: "unknown" }, "b")).toBe(false);
    turn.act("b", { type: "shirokuma-target", playerId: "b" });
    expect(turn.state).toMatchObject({ phase: "vote", votes: {}, eventQueue: [], hands: exhausted.hands });
  });

  it("ダウンの交換では直前の札より小さい自分の札だけが使える", () => {
    const turn = play(enterEventTurn({
      ...exhausted, eventQueue: ["tuning"], track: { up: [], down: [30, 18, 10], recycleBox: null },
      hands: { ...exhausted.hands, b: [19, 15] },
    }));
    const swap = (replacementCard: number) => ({ type: "tuning-swap", trackChoice: "down", replacementCard } as const);
    expect(game.validateMove(turn.state, swap(19), "b")).toBe(false);
    expect(game.validateMove(turn.state, swap(9), "b")).toBe(false);
    expect(game.validateMove(turn.state, { ...swap(15), trackChoice: "up" }, "b")).toBe(false);
    expect(game.validateMove(turn.state, swap(9), "c")).toBe(false);
    turn.act("b", swap(15));
    expect(turn.state.track.down).toEqual([30, 18, 15]);
    expect(turn.state.hands.b).toEqual([19, 10]);
    expect(turn.state).toMatchObject({ phase: "dice-roll", repairDutyIndex: 2 });
  });

  it("最後の1枚を箱に置いて全員の手札がなくなれば、次のイベントより修理成功を優先する", () => {
    const turn = play({
      ...exhausted, phase: "repair", hands: { a: [], b: [], c: [], d: [] },
      track: { up: Array.from({ length: 29 }, (_, i) => i + 1), down: [], recycleBox: null },
      revealedCards: [30], eventTurnActive: true, eventQueue: ["okami"],
    });
    turn.act("a", { type: "place-card", card: 30, destination: "recycle" });
    expect(turn.state).toMatchObject({ phase: "finished", result: { winner: "nyamens", reason: "repair-complete" } });
  });
});

describe("以前の対戦の復帰", () => {
  it.each([
    { hands: { a: [1], b: [], c: [9], d: [13] }, phase: "vote" },
    { hands: { a: [], b: [], c: [], d: [] }, phase: "finished" },
  ])("手札0枚でオオカミの提出待ちのまま保存されていても、当番が確定して $phase に進める", ({ hands, phase }) => {
    const turn = play(drawState({
      phase: "card-selection", okamiActive: true, eventTurnActive: true,
      drawPile: [], drawQueue: [], hands,
    }));
    const confirm = { type: "confirm-submission" } as const;
    expect(game.validateMove(turn.state, confirm, "b")).toBe(false);
    turn.act("a", confirm);
    expect(turn.state.phase).toBe(phase);
    expect(turn.state.hands).toEqual(hands);
  });
});
