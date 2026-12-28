import { describe, expect, it } from "vitest";
import { fixedRuntime, replayGame } from "../../../testing/replay.js";
import { timeBombDefinition as game } from "../definition.js";
import type { TimeBombMove, TimeBombState, Wire } from "../types.js";

const ids = [..."abcdefgh"];
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function dealMove(s: TimeBombState, includeSpy = false): TimeBombMove {
  return { type: "deal", matchId: s.board.matchId, includeSpy };
}

function cutMove(s: TimeBombState, targetId: string, position = 1): Extract<TimeBombMove, { type: "cut" }> {
  return { type: "cut", matchId: s.board.matchId, turn: s.board.history.length + 1, targetId, position };
}

function table(seed: number, spy = false, n = 4) {
  const runtime = fixedRuntime(seed);
  const players = ids.slice(0, n);
  const host = players.at(-1)!;
  let s = game.createInitialState(players, host, runtime);
  const steps: { playerId: string; move: TimeBombMove }[] = [];
  function play(playerId: string, move: TimeBombMove) {
    const parsed = game.parseMove(clone(move));
    expect(parsed).toEqual(move);
    expect(game.validateMove(s, parsed!, playerId)).toBe(true);
    steps.push({ playerId, move });
    s = game.applyMove(s, parsed!, playerId, runtime);
  }
  play(host, dealMove(s, spy));
  return {
    get state() { return s; },
    cut(id: string, position = 1) {
      play(game.getCurrentPlayerId(s), cutMove(s, id, position));
      return s.board.history.at(-1)!.wire;
    },
    restore() { s = clone(s); },
    replay() { return replayGame(game, { playerIds: players, hostId: host, seed, steps }); },
  };
}

describe("配札と設定", () => {
  it.each(["", "ab", "abcdefghi", "aba"])("開始・再戦の参加者が不正なら配らない (%s)", names => {
    expect(() => game.createInitialState([...names])).toThrow();
  });

  it("ホストのみが初期設定を一度確定できる。最初の係は抽選済みの先頭の席", () => {
    const initial = game.createInitialState(["c", "a", "b"], "a");
    expect(() => game.createInitialState(["c", "a", "b"], "other")).toThrow();
    expect(game.getCurrentPlayerId(initial)).toBe("a");
    expect(initial.board).toMatchObject({ phase: "setup", includeSpy: false, cutterId: null });
    expect(initial.seats.every(s => !s.role && !s.wires.length)).toBe(true);
    expect(game.getPlayerView(initial, "b").myCounts).toBeNull();
    const deal = dealMove(initial, true);
    expect(game.validateMove(initial, deal, "c")).toBe(false);
    expect(game.validateMove(initial, cutMove(initial, "b"), "a")).toBe(false);
    expect(game.validateMove(initial, deal, "a")).toBe(true);
    const s = game.applyMove(initial, deal, "a");
    expect(s.board).toMatchObject({
      phase: "playing", includeSpy: true, cutterId: "c", round: 1, defused: 0, cutsThisRound: 0,
      history: [], outcome: null,
    });
    expect(game.getCurrentPlayerId(s)).toBe("c");
    expect(game.validateMove(s, deal, "a")).toBe(false);
    expect(game.validateMove(s, dealMove(s), "a")).toBe(false);
    expect(initial.board.phase).toBe("setup");
  });

  for (const spy of [false, true]) {
    it.each([
      [3, 2, 2], [4, 3, 2], [5, 3, 2], [6, 4, 2], [7, 5, 3], [8, 5, 3],
    ])(`%i人の陣営札・導線と本人別の配信（スパイ設定 ${spy}）`, (n, police, bomber) => {
      const t = table(42, spy, n);
      const s = t.state;
      const roles = { police, bomber, spy: +spy };
      const wires = { defuse: n, boom: 1, silent: 4 * n - 1 };
      expect(s.seats.map(seat => seat.id)).toEqual(ids.slice(0, n));
      for (const [role, count] of Object.entries(roles)) {
        expect(s.seats.filter(seat => seat.role === role).length).toBeLessThanOrEqual(count);
      }
      for (const [kind, count] of Object.entries(wires)) {
        expect(s.seats.flatMap(seat => seat.wires).filter(w => w.kind === kind)).toHaveLength(count);
      }
      for (const me of s.seats) {
        expect(me.role).not.toBeNull();
        expect(me.wires).toHaveLength(5);
        const view = clone(game.getPlayerView(s, me.id));
        expect(view.deck).toEqual({ roles, wires });
        expect(view.board.includeSpy).toBe(spy);
        expect(view.seats).toEqual(s.seats.map(p => ({
          id: p.id, role: p === me ? me.role : null, wires: Array(5).fill(null),
        })));
        expect(view.myCounts).toEqual(Object.fromEntries(Object.keys(wires).map(kind => [
          kind, me.wires.filter(w => w.kind === kind).length,
        ])));
      }
      expect(game.getPlayerView(s, "absent").myCounts).toBeNull();
      expect(t.replay()).toEqual(s);
    });
  }
});

describe("切断と公開範囲", () => {
  it("手の形式、整数、余分な送信者や種類の指定を検査する", () => {
    const s = table(7).state;
    const m = cutMove(s, "b");
    for (const bad of [
      null, [], { type: "pass" }, { ...dealMove(s), includeSpy: 1 }, { ...dealMove(s), matchId: "" },
      { ...m, matchId: undefined }, { ...m, targetId: 2 }, { ...m, playerId: "a" }, { ...m, wire: "defuse" },
      ...[0, -1, 1.5, "1", NaN, Infinity, undefined].flatMap(value => [
        { ...m, turn: value }, { ...m, position: value },
      ]),
      { ...m, position: 6 },
    ]) expect(game.parseMove(bad)).toBeNull();
  });

  it("手番違い・自分・無効な席や位置・再送・過去や先の手を拒否し、元の状態を変えない", () => {
    const t = table(7);
    const first = cutMove(t.state, "b", 2);
    function reject(move: TimeBombMove, player = "a") {
      const original = clone(t.state);
      expect(game.validateMove(t.state, move, player)).toBe(false);
      expect(game.applyMove(t.state, move, player)).toEqual(original);
      expect(t.state).toEqual(original);
    }
    reject(first, "c");
    for (const id of ["a", "unknown", "constructor", "__proto__"]) reject(cutMove(t.state, id));
    for (const pos of [-1, 0, 1.5, 6]) reject(cutMove(t.state, "b", pos));
    reject({ ...first, matchId: "old" });
    reject({ ...first, turn: 2 });
    t.cut("b", 2);
    reject(first);
    t.cut("a");
    reject(first);
    reject(cutMove(t.state, "b", 2));
    expect(game.validateMove(t.state, cutMove(t.state, "b", 1), "a")).toBe(true);
  });

  it("Bの2番だけを公開し、復帰した本人と第三者の視点・内訳・ログを保つ", () => {
    const t = table(7);
    const before = game.getPlayerView(t.state, "b");
    expect(t.cut("b", 2)).toBe("defuse");
    t.restore();
    const b = game.getPlayerView(t.state, "b");
    const c = game.getPlayerView(t.state, "c");
    expect(b.board).toEqual(c.board);
    expect(b.board.history).toEqual([{
      turn: 1, round: 1, roundTurn: 1, cutterId: "a", targetId: "b", position: 2, wire: "defuse",
    }]);
    expect(game.getCurrentPlayerId(b)).toBe("b");
    expect(b.seats[1].wires).toEqual([null, "defuse", null, null, null]);
    expect(c.seats[1]).toEqual({ ...b.seats[1], role: null });
    expect(b.myCounts).toEqual({ ...before.myCounts, defuse: before.myCounts!.defuse - 1 });
    expect(game.getLogHistory!(c)).toEqual(game.getLogEntries!(before, b));
    expect(game.getLogEntries!(c, clone(c))).toEqual([]);
    expect(game.getLogHistory!(c)[0]).toMatchObject({ playerId: "a", message: "2番席の2番を切断　解除" });
    // 配置や他の席の秘密だけを入れ替えても配信 JSON は変わらない。
    const changed = clone(t.state);
    const [aSeat, bSeat, cSeat] = changed.seats;
    cSeat.wires.reverse();
    [aSeat.role, bSeat.role] = [bSeat.role, aSeat.role];
    [aSeat.wires[0], bSeat.wires[2]] = [bSeat.wires[2], aSeat.wires[0]];
    expect(game.getPlayerView(changed, "c")).toEqual(c);
    expect(t.replay()).toEqual(t.state);
  });

  it("4人の進行例で4回切るとDに交代し、未切断の16枚だけを配り直す", () => {
    const t = table(7);
    const initial = t.state;
    expect([t.cut("b", 2), t.cut("c"), t.cut("b", 3), t.cut("d")])
      .toEqual(["defuse", "silent", "silent", "defuse"]);
    const { board, seats } = t.state;
    expect(board).toMatchObject({ round: 2, cutsThisRound: 0, cutterId: "d", defused: 2 });
    expect(board.history.map(c => c.cutterId)).toEqual(["a", "b", "c", "b"]);
    expect(seats.map(s => s.role)).toEqual(initial.seats.map(s => s.role));
    expect(seats.map(s => s.wires.length)).toEqual([4, 4, 4, 4]);
    const remaining = seats.flatMap(s => s.wires);
    expect(remaining.every(w => !w.cut)).toBe(true);
    expect(remaining.filter(w => w.kind === "defuse")).toHaveLength(2);
    expect(remaining.filter(w => w.kind === "boom")).toHaveLength(1);
    expect(game.validateMove(t.state, cutMove(t.state, "a", 5), "d")).toBe(false);
    expect(game.getLogHistory!(game.getPlayerView(t.state, "a"))).toHaveLength(4);
    t.cut("a");
    expect(t.state.board.history.at(-1)).toMatchObject({ turn: 5, round: 2, roundTurn: 1, cutterId: "d" });
    expect(t.replay()).toEqual(t.state);
  });
});

describe("決着と再戦", () => {
  it("初手の爆発で終了し、順位は勝者と敗者の中でそれぞれ席順を保つ", () => {
    const t = table(1);
    expect(t.cut("b")).toBe("boom");
    const s = t.state;
    expect(game.getStatus(s)).toBe("finished");
    expect(game.getCurrentPlayerId(s)).toBe("");
    expect(s.board).toMatchObject({ round: 1, cutsThisRound: 1, cutterId: null });
    const winners = s.seats.filter(p => p.role === "bomber").map(p => p.id);
    expect(winners).toHaveLength(2);
    const losers = s.seats.filter(p => p.role !== "bomber").map(p => p.id);
    expect(game.getResult!(s)).toEqual({ winners, reason: "爆発", ranking: [...winners, ...losers] });
    expect(game.validateMove(s, cutMove(s, "c"), "b")).toBe(false);
    expect(game.validateMove(s, dealMove(s), "d")).toBe(false);
    for (const viewer of s.seats) {
      const v = game.getPlayerView(clone(s), viewer.id);
      expect(v.seats).toEqual(s.seats.map(({ id, role }) => ({
        id, role, wires: id === "b" ? ["boom", null, null, null, null] : Array(5).fill(null),
      })));
      expect(v.board.outcome).toEqual({ reason: "爆発", faction: "bomber", winners });
      expect(v.myCounts!.boom).toBe(0);
    }
    expect(game.getResult!(clone(s))).toEqual(game.getResult!(s));
    expect(t.replay()).toEqual(s);
  });

  it("第1ラウンドで全て解除すれば配り直さずに時空警察が勝つ", () => {
    const t = table(625, false, 3);
    for (const id of "bca") expect(t.cut(id)).toBe("defuse");
    expect(t.state.board).toMatchObject({
      round: 1, defused: 3, cutsThisRound: 3, cutterId: null,
      outcome: { reason: "完全解除", faction: "police" },
    });
    expect(t.state.seats.every(s => s.wires.length === 5)).toBe(true);
    expect(t.state.board.outcome!.winners.length).toBeGreaterThan(0);
  });

  it.each([
    { seed: 361, n: 3, targets: "bca", reason: "完全解除", faction: "police" },
    { seed: 767, n: 4, targets: "b", reason: "爆発", faction: "bomber" },
  ])("$n人で$factionがすべて余ると$reasonでも全員敗北", ({ seed, n, targets, reason, faction }) => {
    const t = table(seed, true, n);
    expect(t.state.seats.every(s => s.role !== faction)).toBe(true);
    for (const id of targets) t.cut(id);
    expect(t.state.board.outcome).toEqual({ reason, faction, winners: [] });
    expect(game.getResult!(t.state)).toEqual({ ranking: null, winners: [], reason });
  });

  // 最初の3ラウンドは毎回 B→C→D→A の各1番。最終ラウンドは B1→A1→B2。
  function lastTurn(seed: number, spy: boolean) {
    const t = table(seed, spy);
    for (let round = 1; round <= 3; round++) {
      for (const id of "bcda") t.cut(id);
      expect(t.state.seats.every(s => s.wires.length === 5 - round && s.wires.every(w => !w.cut))).toBe(true);
      expect(t.state.board).toMatchObject({ round: round + 1, cutterId: "a", cutsThisRound: 0 });
      t.restore();
    }
    expect([t.cut("b"), t.cut("a"), t.cut("b", 2)]).toEqual(["silent", "silent", "silent"]);
    expect(t.state.board).toMatchObject({ round: 4, cutsThisRound: 3, cutterId: "b" });
    expect(game.getPlayerView(t.state, "b").myCounts).toEqual({ defuse: 0, silent: 0, boom: 0 });
    for (const id of "acd") expect(game.validateMove(t.state, cutMove(t.state, id, 2), "b")).toBe(true);
    return t;
  }

  function finish(t: ReturnType<typeof table>, kind: Wire) {
    const target = t.state.seats.find(seat => seat.wires.some(w => !w.cut && w.kind === kind))!;
    const position = target.wires.findIndex(w => !w.cut && w.kind === kind) + 1;
    expect(t.cut(target.id, position)).toBe(kind);
    expect(t.state.board.history.at(-1)).toMatchObject({ turn: 16, round: 4, roundTurn: 4, cutterId: "b" });
    expect(t.state.board.cutterId).toBeNull();
    expect(t.state.seats.flatMap(s => s.wires.filter(w => !w.cut))).toHaveLength(4);
    expect(t.replay()).toEqual(t.state);
    return t.state.board.outcome;
  }

  it.each([
    { seed: 20, spy: false }, { seed: 27, spy: true }, { seed: 78, spy: true },
  ])("手札0枚のBが最終手を担当し、最後の解除と爆発は時間切れに優先する ($seed)", ({ seed, spy }) => {
    const t = lastTurn(seed, spy);
    expect(t.state.board.defused).toBe(3);
    expect(finish(t, "defuse")).toMatchObject({ reason: "完全解除", faction: "police" });
    expect(finish(lastTurn(seed, spy), "boom")).toMatchObject({ reason: "爆発", faction: "bomber" });
  });

  it.each([
    { seed: 18, spy: true, faction: "spy" },
    { seed: 44, spy: true, faction: "bomber" },
    { seed: 24, spy: false, faction: "bomber" },
  ])("最終手で3枚目を解除して時間切れ。実際の配札で$factionの勝利 ($seed)", ({ seed, spy, faction }) => {
    const t = lastTurn(seed, spy);
    expect(t.state.board.defused).toBe(2);
    expect(t.state.seats.some(s => s.role === "spy")).toBe(faction === "spy");
    expect(finish(t, "defuse")).toEqual({
      reason: "時間切れ", faction,
      winners: t.state.seats.filter(s => s.role === faction).map(s => s.id),
    });
    expect(t.state.board.defused).toBe(3);
  });

  it("再戦は新しい対戦IDで設定から始まり、前の設定・切断を同じ手番でも拒否する", () => {
    const t = table(767, true);
    const first = cutMove(t.state, "b");
    const oldDeal = dealMove(t.state, true);
    t.cut("b");
    expect(t.state.board.phase).toBe("finished");
    const initial = game.createInitialState(ids.slice(0, 4), "d");
    expect(initial.board.matchId).not.toBe(game.createInitialState(ids.slice(0, 4), "d").board.matchId);
    expect(game.validateMove(initial, oldDeal, "d")).toBe(false);
    expect(initial.board).toMatchObject({ phase: "setup", includeSpy: false, history: [], outcome: null });
    const next = game.applyMove(initial, dealMove(initial), "d");
    expect(game.validateMove(next, first, "a")).toBe(false);
    expect(game.validateMove(next, cutMove(next, "b"), "a")).toBe(true);
    expect(next.board).toMatchObject({ round: 1, cutterId: "a", cutsThisRound: 0, defused: 0, history: [] });
  });
});
