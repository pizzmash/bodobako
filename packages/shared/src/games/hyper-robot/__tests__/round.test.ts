import { afterEach, describe, expect, it, vi } from "vitest";
import { hyperRobotDefinition as game } from "../definition.js";
import type { HyperRobotMove, HyperRobotState } from "../types.js";

function act(state: HyperRobotState, id: string, raw: HyperRobotMove) {
  const move = game.parseMove!(JSON.parse(JSON.stringify({ round: state.round, ...raw })));
  expect(move).not.toBeNull();
  expect(game.validateMove(state, move!, id)).toBe(true);
  return game.applyMove(state, move!, id);
}

function start(...ids: string[]) {
  const initial = game.createInitialState(ids.length ? ids : ["b", "a"], "a");
  expect(game.getCurrentPlayerId(initial)).toBe("a");
  return act(initial, "a", { type: "start-game", winChips: 3 });
}

function expire(state: HyperRobotState) {
  const timer = game.getTimer!(state)!;
  vi.setSystemTime(timer.at);
  return game.applyMove(state, timer.move, "");
}

afterEach(() => vi.useRealTimers());

describe("宣言とパス", () => {
  it("宣言前のパスは取り消せる。全員がパスすれば同じ盤面で次の目標へ", () => {
    const initial = start();
    const pass = act(initial, "a", { type: "pass" });
    expect(game.getTimer!(pass)).toBeNull();
    expect(game.validateMove(pass, { type: "pass" }, "a")).toBe(false);
    expect(game.validateMove(pass, { type: "bid", count: 5 }, "a")).toBe(false);
    expect(act(pass, "a", { type: "unconfirm-bid" }).confirmedBidders).toEqual([]);
    const next = act(pass, "b", { type: "pass" });
    expect(next.lastSkip).toBe("all-pass");
    expect(next.currentTarget).not.toEqual(initial.currentTarget);
    expect(next.robots).toEqual(initial.robots);
    expect(next.chips).toEqual(initial.chips);
    expect(next.confirmedBidders).toEqual([]);
    expect(game.validateMove(next, { type: "pass", round: initial.round }, "b")).toBe(false);
    expect(game.getLogEntries!(pass, next)[0].message).toContain("全員パス");
  });

  it("確定とパスが揃えば宣言者だけが解答する。パスした人も再宣言で参加可能", () => {
    let s = start("c", "a", "b");
    expect(game.validateMove(s, { type: "confirm-bid" }, "a")).toBe(false);
    s = act(s, "b", { type: "bid", count: 6 });
    expect(game.validateMove(s, { type: "pass" }, "b")).toBe(false);
    s = act(s, "b", { type: "confirm-bid" });
    expect(game.validateMove(s, { type: "bid", count: 5 }, "b")).toBe(false);
    s = act(s, "c", { type: "pass" });
    s = act(s, "a", { type: "pass" });
    expect(game.getCurrentPlayerId(s)).toBe("b");
    expect(s.deadlineAt).toBeNull();
    const retry = act(s, "b", { type: "give-up" });
    expect(retry.currentTarget).toEqual(s.currentTarget);
    expect(retry.isRetry).toBe(true);
    expect(act(retry, "a", { type: "bid", count: 5 }).bids[0].playerId).toBe("a");
    expect(game.getLogEntries!(s, retry)).toContainEqual({ playerId: "b", message: "ギブアップ" });
  });

  it("締切の強制・範囲外・端数・古いラウンドを受理しない", () => {
    const s = start();
    for (const count of [0, 51, 1.5, Infinity, NaN]) {
      expect(game.parseMove!({ type: "bid", count })).toBeNull();
      expect(game.validateMove(s, { type: "bid", count }, "a")).toBe(false);
    }
    expect(game.parseMove!({ type: "bid", count: 50, round: "1" })).toBeNull();
    expect(game.validateMove(s, { type: "end-bidding" }, "a")).toBe(false);
    expect(game.validateMove(s, { type: "bid", count: 50 }, "b")).toBe(true);
    expect(game.validateMove(s, { type: "bid", count: 2, round: s.round - 1 }, "b")).toBe(false);
    expect(game.validateMove(s, { type: "pass" }, "x")).toBe(false);
  });
});

describe("同期する期限と目標", () => {
  it("旧形式の対戦を復元したときだけ期限を補い、以後の復帰では延長しない", () => {
    vi.useFakeTimers({ now: 3000 });
    function loadOld(state: HyperRobotState) {
      const saved: Partial<HyperRobotState> = { ...state };
      delete saved.deadlineAt;
      delete saved.round;
      delete saved.steps;
      delete saved.lastSkip;
      delete saved.lastFailure;
      return game.restoreState!(saved as HyperRobotState);
    }
    const s = start();
    expect(loadOld(s)).toMatchObject({ round: 1, steps: [], lastSkip: null, deadlineAt: null });
    const bid = loadOld(act(s, "a", { type: "bid", count: 8 }));
    expect(bid.deadlineAt).toBe(63000);
    const saved = { ...bid, timerStartedAt: 500 } as Partial<HyperRobotState> & { timerStartedAt: number };
    delete saved.deadlineAt;
    const migrated = game.restoreState!(saved as HyperRobotState);
    expect(migrated.deadlineAt).toBe(60_500);
    expect(game.getPlayerView(migrated, "a")).toMatchObject({ serverNow: 3000, timerElapsedMs: 2500 });
    expect(game.getPlayerView(migrated, "a")).not.toHaveProperty("timerStartedAt");
    expect(loadOld({ ...s, isRetry: true }).deadlineAt).toBe(63000);
    expect(loadOld({ ...s, phase: "revealing" }).deadlineAt).toBe(8000);
    vi.setSystemTime(56000);
    expect(game.restoreState!(bid)).toBe(bid);
    expect(bid.deadlineAt).toBe(63000);
  });

  it("初回宣言と最少手数の更新だけで60秒に戻り、期限後は次のアラームを残さない", () => {
    vi.useFakeTimers({ now: 1000 });
    let s = start();
    expect(game.getTimer!(s)).toBeNull();
    s = act(s, "a", { type: "bid", count: 7 });
    expect(game.getTimer!(s)).toEqual({ at: 61000, move: { type: "end-bidding" } });
    vi.setSystemTime(55000);
    s = act(s, "b", { type: "bid", count: 8 });
    s = act(s, "b", { type: "bid", count: 7 });
    expect(s.deadlineAt).toBe(61000);
    s = act(s, "b", { type: "bid", count: 6 });
    expect(s.deadlineAt).toBe(115000);
    s = expire(s);
    expect(game.getCurrentPlayerId(s)).toBe("b");
    expect(game.getTimer!(s)).toBeNull();
    s = act(act(s, "b", { type: "give-up" }), "a", { type: "give-up" });
    expect(s.deadlineAt).toBe(175000);
    const next = expire(s);
    expect(next.lastSkip).toBe("timeout");
    expect(next.deadlineAt).toBeNull();
    expect(next.currentTarget).not.toEqual(s.currentTarget);
  });

  it("盤面・残り目標の配信で出題順を漏らさず、17枚ごとに補充する", () => {
    let s = start();
    const drawn = new Set();
    for (let i = 0; i < 17; i++) {
      const view = game.getPlayerView!(s, "a") as HyperRobotState;
      for (const list of [view.allTargets, view.remainingTargets]) {
        expect(list.map((t) => t.id)).toEqual(list.map((t) => t.id).sort((a, b) => a - b));
      }
      drawn.add(s.currentTarget!.id);
      const next = act(s, "a", { type: "skip-target" });
      expect(next.currentTarget!.id).not.toBe(s.currentTarget!.id);
      s = next;
    }
    expect(drawn.size).toBe(17);
    expect(s.remainingTargets).toHaveLength(16);
  });
});

describe("解答の境界条件", () => {
  function onGoal(color: "red" | "rainbow") {
    const state = start();
    const walls = () => Array.from({ length: 16 }, () => Array<boolean>(16).fill(false));
    state.rightWalls = walls();
    state.bottomWalls = walls();
    state.robots = {
      red: { row: 0, col: 0 }, green: { row: 2, col: 4 }, yellow: { row: 3, col: 4 },
      blue: { row: 9, col: 11 }, silver: { row: 12, col: 12 },
    };
    state.currentTarget = { id: 0, color, position: state.robots.red };
    let s = act(state, "a", { type: "bid", count: 2 });
    s = act(s, "b", { type: "bid", count: 4 });
    return act(act(s, "b", { type: "confirm-bid" }), "a", { type: "confirm-bid" });
  }

  it.each(["red", "rainbow"] as const)("開始時に目標上（%s）でも壁に向かうだけで達成せず、次の人に離脱を引き継がない", (color) => {
    const s = onGoal(color);
    const blocked = { type: "move-robot", color: "red", direction: "left" } as const;
    expect(game.validateMove(s, blocked, "a")).toBe(false);
    expect(game.applyMove(s, blocked, "a")).toBe(s);
    const away = act(s, "a", { type: "move-robot", color: "red", direction: "down" });
    expect(away.targetRobotLeftTarget).toBe(true);
    const next = act(away, "a", { type: "give-up" });
    expect(next.steps).toEqual([]);
    expect(next.targetRobotLeftTarget).toBe(false);
    const other = act(next, "b", { type: "move-robot", color: "silver", direction: "right" });
    expect(other.phase).toBe("solving");
    expect(other.chips.b).toBe(0);
  });

  it("切断中に移動とギブアップが続いても、手数切れや架空の移動として記録しない", () => {
    const before = onGoal("red");
    const moved = act(before, "a", { type: "move-robot", color: "red", direction: "down" });
    const next = act(moved, "a", { type: "give-up" });
    const restored = game.getPlayerView!(next, "b") as HyperRobotState;
    const logs = game.getLogEntries!(before, restored);
    expect(logs.filter((entry) => entry.playerId === "a")).toEqual([{ playerId: "a", message: "ギブアップ" }]);
    expect(logs.some((entry) => entry.playerId === "b" && entry.message.includes("次の解答者"))).toBe(true);
  });

  it("通信中断前と失敗時の配置が同じでも、最終手と手数切れを記録する", () => {
    const before = onGoal("red");
    const robots = { ...before.robots, silver: { row: 12, col: 15 } };
    const atEdge = { ...before, robots, robotsSnapshot: robots };
    const left = act(atEdge, "a", { type: "move-robot", color: "silver", direction: "left" });
    const next = act(left, "a", { type: "move-robot", color: "silver", direction: "right" });
    expect(next.lastFailureRobots).toEqual(atEdge.robots);
    const logs = game.getLogEntries!(atEdge, next);
    expect(logs).toContainEqual({ playerId: "a", message: "手数切れ" });
    expect(logs).toContainEqual({ playerId: "a", message: "右 へ移動", metadata: { robotColor: "silver" } });
  });

  it("重複操作を拒否し、ちょうど宣言手数で達成しても5秒後に配置を引き継ぐ", () => {
    vi.useFakeTimers({ now: 1000 });
    const s = onGoal("red");
    const first = act(s, "a", { type: "move-robot", color: "red", direction: "right", moveCount: 0 });
    const back = { type: "move-robot", color: "red", direction: "left" } as const;
    expect(game.validateMove(first, { ...back, moveCount: 0 }, "a")).toBe(false);
    const won = act(first, "a", { ...back, moveCount: 1 });
    expect(won.steps).toHaveLength(2);
    expect(won.chips.a).toBe(1);
    expect(game.getTimer!(won)).toEqual({ at: 6000, move: { type: "next-target" } });
    const next = expire(won);
    expect(next.robots).toEqual(won.robots);
    expect(next.moveCount).toBe(0);
    expect(next.steps).toEqual([]);
    expect(next.deadlineAt).toBeNull();
  });
});
