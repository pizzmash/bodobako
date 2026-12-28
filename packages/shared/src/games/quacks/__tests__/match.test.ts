import { describe, expect, it } from "vitest";
import { fixedRuntime } from "../../../testing/replay.js";
import { quacksDefinition as game } from "../definition.js";
import { end, purchaseBlock, rankings, redPlan, result } from "../public.js";
import { advance } from "../round.js";
import { chips, color, seal, supply, tails, track, value, type Chip, type Edition } from "../table.js";
import type { Command, State } from "../types.js";
import { initial, move, options, play, pull, round, setup, view } from "./helpers.js";

it("仕様41　3人の初回から購入・回収・次回のしっぽまで", () => {
  let s = play(initial(3), 0, setup(), () => 0.05);
  expect(s.board).toMatchObject({ card: 2, rubies: 17, stock: { 橙1: 17, 緑1: 12 } });
  expect(s.seats.map((p) => [p.origin, p.bagSize])).toEqual([
    [1, 9],
    [1, 9],
    [1, 9],
  ]);
  s = pull(s, 0, "白2", "緑1", "白3", "橙1", "白1");
  s = play(s, 0, "stop");
  s = pull(s, 1, "白3", "白2", "白2", "白1");
  s = pull(s, 2, "橙1", "白3", "白2", "緑1");
  s = play(s, 2, "stop");
  expect(s.seats.map((p) => p.pot.map((t) => t.pos))).toEqual([
    [3, 4, 7, 8, 9],
    [4, 6, 8, 9],
    [2, 5, 7, 8],
  ]);
  expect(s.seats.map((p) => [p.white, p.dicePos])).toEqual([
    [6, 10],
    [8, 10],
    [5, 9],
  ]);
  expect(s.queue).toEqual([{ seat: 0, kind: "roll" }]);
  s = play(s, 0, "roll");
  s = play(s, 2, "use");
  expect(s.seats.map((p) => p.rubies)).toEqual([1, 1, 3]);
  expect(s.board.rubies).toBe(15);
  s = play(s, 1, "E");
  expect(s.seats.map((p) => p.score)).toEqual([3, 0, 1]);
  s = play(s, 0, { type: "buy", items: ["緑1", "赤1"] });
  s = play(s, 1, { type: "buy", items: ["青2"] });
  s = play(s, 2, { type: "buy", items: ["青1", "橙1"] });
  expect(s.seats.map((p) => p.bagSize)).toEqual([11, 10, 11]);
  s = play(s, 2, "pot");
  expect(s.seats.map((p) => [p.rubies, p.drop, p.tails, p.origin])).toEqual([
    [1, 1, 0, 1],
    [1, 1, 1, 2],
    [1, 2, 1, 3],
  ]);
  expect(s.board).toMatchObject({
    round: 2,
    first: 1,
    card: 24,
    rubies: 17,
    stock: { 橙1: 16, 緑1: 11, 赤1: 11, 青1: 13, 青2: 9 },
  });
  expect(s.board.history[0].seats[0].pot).toHaveLength(5);
});

it("仕様45　同点の最終末尾、D・Eの権利、共同勝者と飛び順位", () => {
  let s = round(24, 4, undefined, 9);
  s.board.phase = "brew";
  s.board.rubies = 0;
  s.seats.forEach((p, i) => {
    p.rubies = 5;
    p.score = [54, 53, 57, 58][i];
    p.stopped = i < 2 ? "ストップ" : "バースト";
    p.origin = [30, 31, 31, 30][i];
  });
  advance(s, () => 0);
  expect(s.queue).toEqual([{ kind: "roll", seat: 1 }]);
  s = play(s, 1, "roll", () => 0.75);
  s = play(s, 2, "D");
  expect(view(s, 0).seats[2].rights).toBeNull();
  expect(view(s, 2).submitted).toEqual({ type: "choose", choice: "D" });
  s = play(s, 3, "E");
  expect(s.seats.map((p) => [p.score, p.rubies, p.d, p.e, p.f])).toEqual([
    [67, 1, 7, 4, 2],
    [67, 1, 8, 4, 2],
    [67, 1, 8, 0, 2],
    [64, 1, 0, 4, 2],
  ]);
  expect(rankings(s.seats).map((r) => r.rank)).toEqual([1, 1, 3, 4]);
  expect(game.getResult!(s)).toMatchObject({ ranking: ["b", "c", "a", "d"], winners: ["b", "c"] });
  expect(s.board).toMatchObject({ round: 9, phase: "finished", rubies: 16 });
  expect(view(s).prompt).toBeNull();
});

it("しっぽは自分の直後から先頭の手前まで。得点周回と木べらの境界", () => {
  expect(
    [
      [0, 1],
      [1, 2],
      [2, 4],
      [16, 20],
      [17, 20],
      [19, 20],
      [48, 52],
      [1, 51],
    ].map(([a, b]) => tails(a, b)),
  ).toEqual([0, 1, 0, 2, 1, 0, 2, 23]);
  expect([0, 1, 50, 51, 100, 101].map(seal)).toEqual([0, 0, 0, 50, 50, 100]);
  expect(track.slice(51).map((t) => [t.coins, t.vp, t.ruby])).toEqual([
    [33, 14, false],
    [33, 14, true],
    [35, 15, false],
  ]);
  expect(Object.values(supply).reduce((a, b) => a + b)).toBe(216);
});

describe("確定、配信、再接続", () => {
  it("ホストだけが設定。未知のキー、偽の出目、重複、別試合、遅延入力を拒否", () => {
    const s = initial();
    const start = move(s, 0, setup());
    expect(game.validateMove(s, start, "b")).toBe(false);
    expect(game.validateMove(s, start, "z")).toBe(false);
    for (const bad of [
      { ...start, result: 1 },
      { ...start, decision: 1.2 },
      { ...start, settings: { books: {} } },
      { ...start, type: "buy", items: ["青3"] },
      { ...start, phase: "constructor" },
      { ...start, type: "hack" },
    ])
      expect(game.parseMove(bad)).toBeNull();
    const t = play(s, 0, setup(), () => 0.05);
    const first = move(t, 0, "draw");
    const u = play(t, 1, "draw");
    expect(game.validateMove(u, first, "a")).toBe(true);
    expect(game.validateMove(u, { ...first, matchId: "before" }, "a")).toBe(false);
    expect(game.validateMove(play(u, 0, "draw"), first, "a")).toBe(false);
    expect(t.board.events.length).toBeLessThan(u.board.events.length);
  });
  it("T37・38　確定内容を隠し、合図が揃ってから一度だけ抽選する", () => {
    const start = round(24, 3, undefined, 9);
    const a = move(start, 0, "stop");
    const c = move(start, 2, "draw");
    const never = () => {
      throw new Error("公開前の抽選");
    };
    let s = play(start, 0, "stop", never);
    const other = play(start, 0, "draw", never);
    expect(view(s, 1)).toEqual(view(other, 1));
    expect(view(JSON.parse(JSON.stringify(s)), 0).submitted).toEqual({ type: "choose", choice: "stop" });
    expect(game.validateMove(s, a, "a")).toBe(false);
    s = play(s, 1, "draw", never);
    expect(game.validateMove(s, c, "c")).toBe(true);
    s = play(s, 2, "draw", () => 0.8);
    expect(s.board).toMatchObject({ phase: "signal", signal: 2 });
    expect(s.seats.map((p) => [p.bagSize, p.stopped])).toEqual([
      [9, "ストップ"],
      [8, null],
      [8, null],
    ]);
    expect(game.validateMove(s, a, "a")).toBe(false);
    expect(game.validateMove(s, c, "c")).toBe(false);
  });
  it("T39　青の候補は本人だけに提示し、復帰でも同じ。相手は残数と確認枚数だけ", () => {
    const s = round(24, 2, (t) => {
      t.hidden[0].bag = ["青2", "紫1", "黄4", "白1"];
    });
    const t = play(pull(s, 0, "青2"), 0, "use");
    const restored = JSON.parse(JSON.stringify(t));
    expect(view(restored, 0)).toEqual(view(t, 0));
    expect(view(t).candidates).toEqual(["紫1", "黄4"]);
    expect(view(t, 1).seats[0]).toMatchObject({ checking: 2, bagSize: 1 });
    const different = structuredClone(t);
    different.hidden[0].candidates = ["白3", "白3"];
    different.hidden[0].bag = ["緑1"];
    different.deck.reverse();
    expect(view(different, 1)).toEqual(view(t, 1));
    expect(game.getLogEntries!(view(s, 1), view(t, 1))).toEqual(game.getLogEntries!(view(s, 1), view(different, 1)));
    expect(view(play(t, 0, "pass")).candidates).toEqual([]);
  });
});

function decide(s: State, i: number, random: () => number): Command {
  const { prompt } = view(s, i);
  const p = s.seats[i];
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  if (prompt!.kind === "buy") {
    const items: Chip[] = [];
    for (let n = 0; n < 2; n++) {
      const legal = chips.filter((c) => !purchaseBlock(s.board, p, items, c));
      if (legal.length) items.push(pick(legal));
    }
    return { type: "buy", items };
  }
  if (prompt!.kind === "reds") {
    const order = { type: "reds" as const, indices: [0], double: p.double };
    return redPlan(p, order) ? order : { ...order, double: false };
  }
  const keys = options(s, i);
  let choice = pick(keys);
  if (keys.includes("draw") && p.white < 6) choice = "draw";
  if (choice === "pass" || choice === "end") choice = keys[0];
  return { type: "choose", choice };
}

for (const n of [2, 3, 4])
  it(`${n}席・全セットと両面を9回通し、配信・現物・ルビー・山を検算`, () => {
    for (let code = 0; code < 12; code++) {
      const { random } = fixedRuntime(n * 187 + code);
      const start = setup((1 + (code % 4)) as Edition, (code >= 4 && code < 8) || code >= 10, code % 3 === 0);
      if (code >= 8 && start.type === "start") {
        const edition = () => (1 + Math.floor(random() * 4)) as Edition;
        start.settings.first = Math.floor(random() * n);
        start.settings.books = { 緑: edition(), 青: edition(), 赤: edition(), 黄: edition(), 紫: edition() };
      }
      let s = play(initial(n), 0, start, random);
      for (let turn = 0; turn < 2000 && game.getStatus(s) === "playing"; turn++) {
        const active = s.seats.filter((p) => p.active);
        if (!active.length) throw new Error("進行停止 " + s.board.phase);
        const i = active[Math.floor(random() * active.length)].index;
        if (turn % 17 === 0) {
          const restored = JSON.parse(JSON.stringify(s));
          expect(view(restored, i)).toEqual(view(s, i));
          s = restored;
        }
        s = play(s, i, decide(s, i, random), random);
        expect(s.seats.reduce((sum, p) => sum + p.rubies, s.board.rubies)).toBe(20);
        for (const p of s.seats) {
          if (end(p) > 52 || result(p).pos !== end(p) + 1) throw new Error("鍋の終点を超えた");
          const white = p.pot.reduce((sum, t) => sum + (color(t.chip) === "白" ? value(t.chip) : 0), 0);
          if (p.white !== white) throw new Error("白合計に印刷値以外を加えた");
        }
        const collected = s.board.round !== 9 && (s.board.phase === "endCard" || s.board.phase === "rubies");
        const used = s.seats.flatMap((p, j) => [
          ...s.hidden[j].bag,
          ...s.hidden[j].candidates,
          ...p.red,
          ...(p.held ? [p.held] : []),
          ...(collected ? [] : [...p.order, ...p.pot.filter((t) => !t.returned).map((t) => t.chip)]),
        ]);
        const totals = { ...s.board.stock };
        for (const c of used) totals[c]++;
        for (const chip of chips) {
          if (color(chip) !== "白" && (totals[chip] !== supply[chip] || s.board.stock[chip] < 0))
            throw new Error("在庫 " + chip);
        }
      }
      expect(game.getStatus(s)).toBe("finished");
      expect(new Set(s.board.history.map((record) => record.card)).size).toBe(9);
      expect(s.deck).toHaveLength(15);
      expect(game.getRanking(s)).toHaveLength(n);
      expect(view(s)).not.toHaveProperty("deck");
    }
  });
