import { describe, expect, it } from "vitest";
import { fixedRuntime, replayGame } from "../../../testing/replay.js";
import { scores } from "../cpu.js";
import { geisterDefinition as game, type State } from "../definition.js";

const setup = { type: "setup", blue: [0, 1, 2, 3] } as const;
const start = () => replayGame(game, {
  seed: 8, playerIds: ["a", "b"],
  steps: ["b", "a"].map(playerId => ({ playerId, move: { ...setup, blue: [...setup.blue] } })),
});

function play(s: State, from: number, to: number) {
  const move = { type: "move", from, to, ply: s.ply } as const;
  expect(game.parseMove(move)).toEqual(move);
  expect(game.validateMove(s, move, s.turn)).toBe(true);
  return game.applyMove(s, move, s.turn);
}

describe("秘密配置と対局", () => {
  it("配置順を問わず確定でき、他席の配置や仮配置は送らない", () => {
    const s = game.createInitialState(["a", "b"], "a", fixedRuntime(3));
    const move = game.parseMove(setup)!;
    expect(game.validateMove(s, move, "x")).toBe(false);
    const next = game.applyMove(s, move, "b");
    expect(game.validateMove(next, move, "b")).toBe(false);
    expect(game.getCurrentPlayerId(next)).toBe("");
    const alt = game.applyMove(s, { type: "setup", blue: [4, 5, 6, 7] }, "b");
    expect(game.getPlayerView(next, "a")).toEqual(game.getPlayerView(alt, "a"));
    const restored = JSON.parse(JSON.stringify(next));
    expect(game.getPlayerView(restored, "b").pieces.slice(8).map(p => p.color))
      .toEqual(["blue", "blue", "blue", "blue", "red", "red", "red", "red"]);
    const ready = game.applyMove(restored, move, "a");
    expect(ready.turn).toBe("a");
    expect(game.getPlayerView(ready, "b").legal).toEqual([]);
    expect(game.getPlayerView(ready, "x").pieces.every(p => p.color === null)).toBe(true);
    expect(game.getPlayerView(ready, "a")).not.toHaveProperty("repetitions");
  });

  it("不正な入力、二重送信、盤端の回り込み、斜め、味方、パスを拒否する", () => {
    for (const blue of [null, [0], [0, 1, 1, 2], [0, 1, 2, 8], [-1, 0, 1, 2], [0, 1, 2, 3.5], ["0", 1, 2, 3]]) {
      expect(game.parseMove({ type: "setup", blue })).toBeNull();
    }
    const s = start();
    const m = { type: "move", from: 25, to: 19, ply: 0 } as const;
    for (const to of [-2, 1.5, 36, undefined, NaN, "19"]) expect(game.parseMove({ ...m, to })).toBeNull();
    for (const to of [25, 26, 20, 13, -1]) expect(game.validateMove(s, { ...m, to }, "a")).toBe(false);
    expect(game.validateMove(s, m, "b")).toBe(false);
    expect(game.validateMove(s, { ...m, ply: 2 }, "a")).toBe(false);
    const edge = play(play(s, 25, 24), 10, 16);
    expect(game.validateMove(edge, { ...m, from: 24, to: 23, ply: 2 }, "a")).toBe(false);
    expect(s.pieces[0].pos).toBe(25);
  });

  it("取った駒の色だけを公開し復帰後のログと一致する", () => {
    const before = play(play(start(), 25, 19), 7, 13);
    const after = play(before, 19, 13);
    const view = game.getPlayerView(JSON.parse(JSON.stringify(after)), "a");
    expect(view.pieces.filter(p => p.owner === "b" && p.color)).toEqual([
      { owner: "b", color: "blue", pos: null, moves: 1, capturedAt: { from: 19, to: 13, ply: 3 } },
    ]);
    expect(view.pieces[0].moves).toBe(2);
    expect(game.getLogEntries!(game.getPlayerView(before, "a"), view))
      .toEqual([{ playerId: "a", message: "B4 → B3　青を捕獲", capture: "blue" }]);
    expect(game.getLogHistory!(view)).toHaveLength(3);
  });

  it.each(["blue", "red"])("最後の %s を捕獲したときの勝者。手数上限より勝敗が優先", color => {
    const s = start();
    const targets = s.pieces.filter(p => p.owner === "b" && p.color === color);
    targets.forEach((p, i) => { p.pos = i ? null : 19; });
    s.ply = 299;
    const end = play(s, 25, 19);
    expect(game.getStatus(end)).toBe("finished");
    expect(game.getRanking(end)).toEqual(color === "blue" ? ["a", "b"] : ["b", "a"]);
    expect(game.getPlayerView(end, "a").pieces.every(p => p.color)).toBe(true);
    expect(game.getPlayerView(end, "a").legal).toEqual([]);
  });

  it.each([0, 5, 30, 35])("出口 %i は相手側の青だけが次の自分の手番に使える", exit => {
    const s = start();
    const first = exit < 6;
    s.turn = first ? "a" : "b";
    const p = s.pieces[first ? 0 : 8];
    p.pos = first ? exit + 6 : exit - 6;
    const atExit = play(s, p.pos, exit);
    expect(atExit.result).toBeNull();
    expect(game.getPlayerView(atExit, s.turn).legal).toEqual([]);
    const next = first ? play(atExit, 9, 15) : play(atExit, 26, 20);
    const end = play(next, exit, -1);
    expect(end.result?.ranking?.[0]).toBe(s.turn);
    next.pieces[first ? 0 : 8].color = "red";
    expect(game.getPlayerView(next, s.turn).legal.some(m => m.to < 0)).toBe(false);
  });

  it("初期局面を含む4回目の同一局面、または通算300手で引き分ける", () => {
    let s = start();
    for (let i = 0; i < 3; i++) {
      s = play(play(play(play(s, 25, 24), 10, 11), 24, 25), 11, 10);
      s = JSON.parse(JSON.stringify(s));
      expect(game.getStatus(s)).toBe(i === 2 ? "finished" : "playing");
    }
    expect(game.getResult!(s)).toEqual({ ranking: null, reason: "同じ局面が4回現れました" });
    expect(play({ ...start(), ply: 299 }, 25, 19).result?.reason).toContain("300");
  });
});

describe("ASCII 24", () => {
  it.each([false, true])("tiny.py の6列を等確率で引き、同じ配置の重複を保つ（反転=%s）", mirror => {
    const s = game.createInitialState(["a", "b"], "a", fixedRuntime(8));
    s.mirrors[0] = mirror;
    const view = game.getPlayerView(s, "a");
    const columns = [
      [5, 4, 0, 6], [6, 5, 4, 0], [0, 4, 6, 5],
      [0, 5, 4, 1], [1, 5, 4, 6], [4, 0, 5, 1],
    ];
    columns.forEach((blue, col) => {
      const move = game.cpu!.chooseMove(view, "a", () => (col + 0.5) / 6);
      expect(move).toEqual({ type: "setup", blue: mirror ? blue.map(i => i ^ 3) : blue });
    });
  });

  it("tiny.py の全評価値と一致し、同点の脱出と捕獲を等確率で選ぶ", () => {
    const s = start();
    s.mirrors[0] = false;
    s.pieces.forEach(p => { p.pos = null; });
    Object.assign(s.pieces[0], { pos: 0, moves: 21 });
    Object.assign(s.pieces[1], { pos: 23, moves: 2 });
    Object.assign(s.pieces[4], { pos: 12, moves: 3 });
    s.pieces[8].pos = 6;
    s.pieces[9].pos = 1;
    s.pieces[12].pos = 22;
    const view = game.getPlayerView(s, "a");
    expect(scores(view, "a")).toEqual([43, 31, 70, 49, 16, 70, 37, 15, 31]);
    const pick = (r: number) => game.cpu!.chooseMove(view, "a", () => r);
    for (const r of [0, 0.49999]) expect(pick(r)).toMatchObject({ from: 0, to: -1 });
    for (const r of [0.5, 0.99999]) expect(pick(r)).toMatchObject({ from: 23, to: 22 });
  });

  it.each([
    { first: true, mirror: false, from: 25, to: 19 },
    { first: true, mirror: true, from: 28, to: 22 },
    { first: false, mirror: false, from: 10, to: 16 },
    { first: false, mirror: true, from: 7, to: 13 },
  ])("先手=$first 左右反転=$mirror で Python 版と同じ配置と初手を選ぶ", ({ first, mirror, from, to }) => {
    const order = first ? ["bot", "a"] : ["a", "bot"];
    const s = game.createInitialState(order, "a", { random: () => mirror ? 0.25 : 0.75, now: () => 0 });
    const cpu = game.cpu!;
    const setupMove = cpu.chooseMove(game.getPlayerView(s, "bot"), "bot", () => 0);
    expect(setupMove).toEqual({ type: "setup", blue: mirror ? [6, 7, 3, 5] : [5, 4, 0, 6] });
    const placed = game.applyMove(game.applyMove(s, setupMove, "bot"), game.parseMove(setup)!, "a");
    const state = first ? placed : play(placed, 25, 24);
    const view = game.getPlayerView(JSON.parse(JSON.stringify(state)), "bot");
    expect(cpu.chooseMove(view, "bot", () => 0)).toEqual({ type: "move", from, to, ply: state.ply });
  });

  it("相手の色を入れ替えても同じ手を選び、他席からの代理着手を拒む", () => {
    const initial = game.createInitialState(["bot", "a"], "a", fixedRuntime(1234));
    const cpu = game.cpu!;
    const view = game.getPlayerView(initial, "bot");
    expect(cpu.canAct(view, "bot")).toBe(true);
    const placed = game.applyMove(initial, cpu.chooseMove(view, "bot", () => 0.3), "bot");
    expect(cpu.canAct(game.getPlayerView(placed, "bot"), "bot")).toBe(false);
    const a = game.applyMove(placed, game.parseMove(setup)!, "a");
    const b = game.applyMove(placed, { type: "setup", blue: [4, 5, 6, 7] }, "a");
    expect(game.getPlayerView(a, "a")).toEqual(game.getPlayerView({ ...a, mirrors: [!a.mirrors[0], a.mirrors[1]] }, "a"));
    const pick = (state: State) => cpu.chooseMove(game.getPlayerView(state, "bot"), "bot", () => 0.2);
    expect(pick(a)).toEqual(pick(b));
    expect(game.validateMove(a, pick(a), "a")).toBe(false);
  });

  it("両席が本人の視界だけで配置から終局まで指せる", () => {
    const runtime = fixedRuntime(42);
    let state = game.createInitialState(["a", "b"], "a", runtime);
    for (let i = 0; i < 302 && !state.result; i++) {
      const id = state.turn || state.order[state.ready.length];
      const view = game.getPlayerView(state, id);
      expect(game.cpu!.canAct(view, id)).toBe(true);
      const move = game.cpu!.chooseMove(view, id, () => runtime.random());
      expect(game.parseMove(move)).toEqual(move);
      expect(game.validateMove(state, move, id)).toBe(true);
      state = game.applyMove(state, move, id);
    }
    expect(state.result).toBeTruthy();
    for (const id of state.order) expect(game.cpu!.canAct(game.getPlayerView(state, id), id)).toBe(false);
  });
});
