import { afterEach, describe, expect, it, vi } from "vitest";
import { fixedRuntime } from "../../../testing/replay.js";
import { nyaMensDefinition } from "../definition.js";
import { getRolePool } from "../logic.js";
import type { NyaMensState, NyaMensTrack } from "../types.js";

const P1 = "p1";
const P2 = "p2";

describe("準備と公開範囲", () => {
  it.each([
    [2, 6, 6, 24, 1],
    [3, 5, 5, 20, 1],
    [4, 4, 5, 19, 2],
    [5, 3, 5, 20, 2],
  ])("%i人卓の手札・山札・役職", (count, handSize, eventCount, pileSize, assassins) => {
    const players = [..."abcde"].slice(0, count);
    const state = nyaMensDefinition.createInitialState(players, players.at(-1), fixedRuntime(1));
    const pool = getRolePool(count);
    expect(pool.filter(role => role === "nyamens")).toHaveLength(count);
    expect(pool.filter(role => role === "assassin")).toHaveLength(assassins);
    expect(state.drawPile).toHaveLength(pileSize);
    expect(state.drawPile.filter(card => typeof card === "string")).toHaveLength(eventCount);
    const numbers = [...Object.values(state.hands).flat(), ...state.drawPile.filter(card => typeof card === "number")];
    expect(numbers.sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    for (const id of players) {
      const view = nyaMensDefinition.getPlayerView(state, id);
      expect(view.myHand).toHaveLength(handSize);
      expect(view.otherHandCounts).not.toHaveProperty(id);
      expect(view.assassinIds).toEqual(state.roles[id] === "assassin"
        ? players.filter(other => id !== other && state.roles[other] === "assassin") : []);
      for (const key of ["roles", "hands", "drawPile", "selectedCards"]) expect(view).not.toHaveProperty(key);
      expect(view.revealedRoles).toBeUndefined();
    }
  });

  it("選択の重複と他人の札を拒否し、復帰した相手には同じ枚数ならどの札を選んでも同じ表示を渡す", () => {
    const base = nyaMensDefinition.createInitialState([P1, P2], P1, fixedRuntime(11));
    const state: NyaMensState = { ...base, phase: "card-selection", diceResult: 2 };
    const [first, second] = state.hands[P1];
    const select = (cards: number[]) => ({ type: "select-cards", cards } as const);
    expect(nyaMensDefinition.validateMove(state, select([first, first]), P1)).toBe(false);
    expect(nyaMensDefinition.validateMove(state, select([first]), P2)).toBe(false);
    expect(nyaMensDefinition.validateMove(state, select([]), "unknown")).toBe(false);
    const one = nyaMensDefinition.applyMove(state, select([first]), P1);
    const changed = nyaMensDefinition.applyMove(one, select([second]), P1);
    const restored = JSON.parse(JSON.stringify(changed));
    expect(nyaMensDefinition.getPlayerView(restored, P1).mySelectedCards).toEqual([second]);
    const other = nyaMensDefinition.getPlayerView(restored, P2);
    expect(other).toEqual(nyaMensDefinition.getPlayerView(one, P2));
    expect(other.otherSelectedCounts[P1]).toBe(1);
    expect(other.revealedCards).toBeNull();
  });
});

const makeShiroState = (targetHand: number[], track: NyaMensTrack): NyaMensState => ({
  phase: "event-shirokuma",
  playerOrder: [P1, P2],
  handSize: 4,
  roles: { [P1]: "nyamens", [P2]: "nyamens" },
  hands: { [P1]: [20, 25, 27, 28], [P2]: targetHand },
  drawPile: [],
  burnedCards: [],
  track,
  repairDutyIndex: 0,
  diceResult: null,
  okamiActive: false,
  selectedCards: {},
  revealedCards: null,
  eventQueue: [],
  readyPlayers: [],
  votes: null,
  shirokuma: {},
});

const stuckTrack: NyaMensTrack = { up: [30], recycleBox: 15, down: [1] };

describe("event-shirokuma: 詰みカード選択時 → vote フェーズ移行", () => {
  it("シロクマが詰みカードを選んだとき vote フェーズに移行し、そのカードが revealedCards に残る", () => {
    // target の手札が [10] のみ → ランダム性排除
    const state = makeShiroState([10], stuckTrack);
    const next = nyaMensDefinition.applyMove(
      state,
      { type: "shirokuma-target", playerId: P2 },
      P1
    );
    expect(next.phase).toBe("vote");
    expect(next.votes).toEqual({});
    expect(next.revealedCards).toEqual([10]);
  });
});

describe("event-shirokuma: 配置可能カード選択時 → repair フェーズ移行", () => {
  it("シロクマが配置可能カードを選んだとき repair フェーズに移行する", () => {
    const state = makeShiroState([30], { ...stuckTrack, up: [29] });
    const next = nyaMensDefinition.applyMove(
      state,
      { type: "shirokuma-target", playerId: P2 },
      P1
    );
    expect(next.phase).toBe("repair");
    expect(next.revealedCards).toEqual([30]);
  });
});

describe("repair: 残カードが詰む → vote フェーズ移行", () => {
  it("repair 中に残カードが詰んだとき vote フェーズに移行する", () => {
    // 初めは両方アップに置けるが、30を先に置くと10が置けなくなる。
    const state: NyaMensState = {
      ...makeShiroState([], { ...stuckTrack, up: [9] }),
      phase: "repair",
      revealedCards: [30, 10],
    };
    const next = nyaMensDefinition.applyMove(
      state,
      { type: "place-card", card: 30, destination: "up" },
      P1
    );
    expect(next.phase).toBe("vote");
    expect(next.votes).toEqual({});
    expect(next.track.up).toEqual([9, 30]);
    expect(next.revealedCards).toEqual([10]);
  });
});

describe("repair: 全詰み状態での防御チェック（セーフガード）", () => {
  it("repair フェーズで全詰み状態のとき次の手で vote に移行する", () => {
    // revealedCards: [10], track: up=[30], recycleBox=15, down=[1] → 全詰み
    // applyMove を直接呼び出してセーフガードを確認
    const state: NyaMensState = {
      ...makeShiroState([], stuckTrack),
      phase: "repair",
      revealedCards: [10],
    };
    // validateMove は通らないが applyMove を直接呼ぶ（セーフガードの確認）
    const next = nyaMensDefinition.applyMove(
      state,
      { type: "place-card", card: 10, destination: "up" },
      P1
    );
    expect(next.phase).toBe("vote");
    expect(next.votes).toEqual({});
  });
});
// ---------------------------------------------------------------------------
// draw-cards フェーズ
// ---------------------------------------------------------------------------

const makeDrawState = (overrides: Partial<NyaMensState> = {}): NyaMensState => ({
  phase: "draw-cards",
  playerOrder: [P1, P2],
  handSize: 3,
  roles: { [P1]: "nyamens", [P2]: "nyamens" },
  hands: { [P1]: [1, 2], [P2]: [4, 5, 6] },
  drawPile: [10, 11, 12],
  burnedCards: [],
  track: { up: [], down: [], recycleBox: null },
  repairDutyIndex: 0,
  diceResult: null,
  okamiActive: false,
  selectedCards: {},
  revealedCards: null,
  eventQueue: [],
  readyPlayers: [],
  votes: null,
  drawQueue: [P1],
  drawnCard: null,
  lastDrawer: undefined,
  ...overrides,
});

describe("draw-cards: 通常補充", () => {
  it("P1 が draw-card を送ると手札が 1 枚増え、handSize に達したらキューから外れる", () => {
    // P1: [1,2] → 1枚引くと [1,2,10] = handSize(3) → キューから外れる
    const state = makeDrawState();
    const next = nyaMensDefinition.applyMove(state, { type: "draw-card" }, P1);
    expect(next.hands[P1]).toHaveLength(3);
    expect(next.drawnCard).toBe(10);
    expect(next.lastDrawer).toBe(P1);
    // handSize に達したのでキューから外れ drawQueue は空に
    expect(next.drawQueue).toHaveLength(0);
  });

  it("handSize に達していないときはキューに残り続ける", () => {
    // P1: [1] → 1枚引くと [1,10] = 2枚 < handSize(3) → キューに残る
    const state = makeDrawState({ hands: { [P1]: [1], [P2]: [4, 5, 6] } });
    const next = nyaMensDefinition.applyMove(state, { type: "draw-card" }, P1);
    expect(next.hands[P1]).toHaveLength(2);
    expect(next.drawQueue).toContain(P1);
  });
});

describe("draw-cards: ACK 待ち状態", () => {
  it("drawQueue 空 + drawnCard あり + lastDrawer 一致 → validateMove が true を返す", () => {
    const state = makeDrawState({ drawQueue: [], drawnCard: 10, lastDrawer: P1 });
    expect(nyaMensDefinition.validateMove(state, { type: "draw-card" }, P1)).toBe(true);
  });

  it("drawQueue 空 + drawnCard あり + lastDrawer 不一致 → validateMove が false を返す", () => {
    const state = makeDrawState({ drawQueue: [], drawnCard: 10, lastDrawer: P1 });
    expect(nyaMensDefinition.validateMove(state, { type: "draw-card" }, P2)).toBe(false);
  });

  it("ACK を受けると enterEventTurn が呼ばれ dice-roll に遷移し repairDutyIndex がインクリメントされる", () => {
    const state = makeDrawState({
      drawQueue: [],
      drawnCard: 10,
      lastDrawer: P1,
      hands: { [P1]: [1, 2, 3], [P2]: [4, 5, 6] }, // 全員 handSize 充足
    });
    const next = nyaMensDefinition.applyMove(state, { type: "draw-card" }, P1);
    expect(next.phase).toBe("dice-roll");
    expect(next.drawnCard).toBeUndefined();
    expect(next.lastDrawer).toBeUndefined();
    expect(next.repairDutyIndex).toBe(1); // ローテート済み
  });
});

describe("draw-cards: 山札が空のときスキップ", () => {
  it("山札空で draw-card を送ると drawnCard/lastDrawer をクリアして次へ進む", () => {
    const state = makeDrawState({ drawPile: [], drawQueue: [P1, P2] });
    const next = nyaMensDefinition.applyMove(state, { type: "draw-card" }, P1);
    // P1 がスキップされて P2 の番になる
    expect(next.drawnCard).toBeUndefined();
    expect(next.lastDrawer).toBeUndefined();
    expect(next.drawQueue).toEqual([P2]);
  });

  it("最後の 1 人が山札空でスキップされると enterEventTurn を経て dice-roll に遷移する", () => {
    const state = makeDrawState({ drawPile: [], drawQueue: [P1] });
    const next = nyaMensDefinition.applyMove(state, { type: "draw-card" }, P1);
    expect(next.phase).toBe("dice-roll");
  });
});

// ---------------------------------------------------------------------------
// card-selection: 全手札合計がサイコロ結果より少ない場合
// ---------------------------------------------------------------------------

describe("card-selection: 全手札合計 < diceResult", () => {
  it("全手札 3 枚でサイコロ 5 → 3 枚選択で confirm-submission が通る", () => {
    const state: NyaMensState = {
      ...makeDrawState({ phase: "card-selection" }),
      hands: { [P1]: [1, 2], [P2]: [3] }, // 合計 3 枚
      diceResult: 5,
      selectedCards: { [P1]: [1, 2], [P2]: [3] }, // 全手札選択
    };
    expect(nyaMensDefinition.validateMove(state, { type: "confirm-submission" }, P1)).toBe(true);
  });

  it("全手札 3 枚でサイコロ 5 のとき 2 枚しか選択しないと confirm-submission が通らない", () => {
    const state: NyaMensState = {
      ...makeDrawState({ phase: "card-selection" }),
      hands: { [P1]: [1, 2], [P2]: [3] },
      diceResult: 5,
      selectedCards: { [P1]: [1, 2] }, // 2 枚のみ選択
    };
    expect(nyaMensDefinition.validateMove(state, { type: "confirm-submission" }, P1)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// roll 1/6: リサイクルボックスが空のとき draw-cards フェーズへ
// ---------------------------------------------------------------------------

afterEach(() => vi.restoreAllMocks());

describe("dice-roll roll=1: リサイクルボックス空 → draw-cards フェーズ", () => {
  it("recycleBox=null でロール 1 → 当番プレイヤーが drawQueue に追加される", () => {
    vi.spyOn(Math, "random").mockReturnValue(0); // → roll = 1
    const state: NyaMensState = {
      ...makeDrawState({ phase: "dice-roll" }),
      hands: { [P1]: [1, 2, 3], [P2]: [4, 5, 6] }, // 全員 handSize 充足
      drawPile: [10],
      track: { up: [], down: [], recycleBox: null },
    };
    const next = nyaMensDefinition.applyMove(state, { type: "roll-dice" }, P1);
    expect(next.phase).toBe("draw-cards");
    expect(next.drawQueue).toContain(P1); // 当番プレイヤーが強制追加
    expect(next.diceResult).toBe(1); // diceResult 保持
  });

  it("recycleBox=null + 山札も空 → draw-cards をスキップして dice-roll へ", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const state: NyaMensState = {
      ...makeDrawState({ phase: "dice-roll" }),
      drawPile: [],
      track: { up: [], down: [], recycleBox: null },
    };
    const next = nyaMensDefinition.applyMove(state, { type: "roll-dice" }, P1);
    expect(next.phase).toBe("dice-roll"); // スキップして次ターンへ
  });

  it("recycleBox あり でロール 1 → カードが焼却されて enterDrawPhase へ", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const state: NyaMensState = {
      ...makeDrawState({ phase: "dice-roll" }),
      track: { up: [], down: [], recycleBox: 15 },
    };
    const next = nyaMensDefinition.applyMove(state, { type: "roll-dice" }, P1);
    expect(next.burnedCards).toContain(15);
    expect(next.track.recycleBox).toBeNull();
  });
});

describe("dice-roll roll=6: リサイクルボックス空 → draw-cards フェーズ", () => {
  it("recycleBox=null でロール 6 → 当番プレイヤーが drawQueue に追加される", () => {
    vi.spyOn(Math, "random").mockReturnValue(5 / 6); // floor(5/6*6)=5 → +1 = 6
    const state: NyaMensState = {
      ...makeDrawState({ phase: "dice-roll" }),
      hands: { [P1]: [1, 2, 3], [P2]: [4, 5, 6] },
      drawPile: [10],
      track: { up: [], down: [], recycleBox: null },
    };
    const next = nyaMensDefinition.applyMove(state, { type: "roll-dice" }, P1);
    expect(next.phase).toBe("draw-cards");
    expect(next.drawQueue).toContain(P1);
    expect(next.diceResult).toBe(6);
  });

  it("recycleBox あり でロール 6 → リサイクルカードが当番の手札に加わる", () => {
    vi.spyOn(Math, "random").mockReturnValue(5 / 6);
    const state: NyaMensState = {
      ...makeDrawState({ phase: "dice-roll" }),
      hands: { [P1]: [1, 2], [P2]: [4, 5, 6] },
      track: { up: [], down: [], recycleBox: 15 },
    };
    const next = nyaMensDefinition.applyMove(state, { type: "roll-dice" }, P1);
    expect(next.hands[P1]).toContain(15);
    expect(next.track.recycleBox).toBeNull();
  });
});

describe("修理・補充の境界", () => {
  it("1枚でも置き場がなければ、置ける札を先に操作させずに全提出札を公開して投票に移る", () => {
    const state = makeDrawState({
      phase: "card-selection", diceResult: 2,
      track: { up: [20], down: [10], recycleBox: 7 },
      hands: { [P1]: [15], [P2]: [24] },
      selectedCards: { [P1]: [15], [P2]: [24] },
    });
    const next = nyaMensDefinition.applyMove(state, { type: "confirm-submission" }, P1, fixedRuntime(1));
    expect(next).toMatchObject({ phase: "vote", votes: {}, selectedCards: {}, track: state.track });
    expect(next.revealedCards?.slice().sort((a, b) => a - b)).toEqual([15, 24]);
  });

  it("最後に引いた人が当番と異なる場合、確認を待つ手番と数字札の公開先は引いた人だけ", () => {
    const state = makeDrawState({ drawQueue: [P2], hands: { [P1]: [1, 2, 3], [P2]: [4, 5] } });
    const next = nyaMensDefinition.applyMove(state, { type: "draw-card" }, P2);
    const other = nyaMensDefinition.getPlayerView(next, P1);
    expect(nyaMensDefinition.getCurrentPlayerId(next)).toBe(P2);
    expect(nyaMensDefinition.getCurrentPlayerId(other)).toBe(P2);
    expect(other.drawnCard).toBeNull();
    expect(nyaMensDefinition.getPlayerView(next, P2).drawnCard).toBe(10);
  });

  it.each([10, "shirokuma"] as const)("山札の最後の1枚が %s なら残りの席の補充を待たず、引いた人が確認する", card => {
    const state = makeDrawState({
      hands: { [P1]: [1], [P2]: [4] }, drawPile: [card], drawQueue: [P1, P2],
    });
    const next = nyaMensDefinition.applyMove(state, { type: "draw-card" }, P1);
    expect(next).toMatchObject({ phase: "draw-cards", drawQueue: [], lastDrawer: P1, drawnCard: card });
    expect(nyaMensDefinition.validateMove(next, { type: "draw-card" }, P2)).toBe(false);
    const after = nyaMensDefinition.applyMove(next, { type: "draw-card" }, P1);
    expect(after.phase).toBe(card === 10 ? "dice-roll" : "event-shirokuma");
    expect(after.repairDutyIndex).toBe(1);
  });

  it("同種イベントを連続で引くと、各席に1枚ずつログが残る", () => {
    const state = makeDrawState({ drawPile: ["okami", "okami", 9] });
    const once = nyaMensDefinition.applyMove(state, { type: "draw-card" }, P1);
    const twice = nyaMensDefinition.applyMove(once, { type: "draw-card" }, P1);
    for (const id of state.playerOrder) {
      const [before, first, second] = [state, once, twice].map(s => nyaMensDefinition.getPlayerView(s, id));
      const log = nyaMensDefinition.getLogEntries!(before, first);
      expect(log).toHaveLength(1);
      expect(nyaMensDefinition.getLogEntries!(first, second)).toEqual(log);
      expect(nyaMensDefinition.getLogEntries!(second, second)).toEqual([]);
    }
  });
});

describe("投票の公開と決着", () => {
  it("復帰しても他人の投票先は開票まで分からず、投票済みの席と自分の票は分かる", () => {
    const vote = makeDrawState({ phase: "vote", roles: { [P1]: "assassin", [P2]: "nyamens" }, votes: {} });
    const voted = nyaMensDefinition.applyMove(vote, { type: "vote", target: P1 }, P2);
    const restored = JSON.parse(JSON.stringify(voted));
    const other = nyaMensDefinition.getPlayerView(restored, P1);
    expect(other.votes).toEqual({ [P2]: null });
    expect(other).toEqual(nyaMensDefinition.getPlayerView({ ...voted, votes: { [P2]: "none" } }, P1));
    expect(nyaMensDefinition.getPlayerView(restored, P2).votes).toEqual({ [P2]: P1 });
    expect(nyaMensDefinition.validateMove(restored, { type: "vote", target: "none" }, P2)).toBe(false);
    expect(nyaMensDefinition.validateMove(restored, { type: "vote", target: "unknown" }, P1)).toBe(false);
    const done = nyaMensDefinition.applyMove(restored, { type: "vote", target: P1 }, P1);
    expect(nyaMensDefinition.getRanking(done)).toEqual([P2, P1]);
    for (const id of vote.playerOrder) {
      expect(nyaMensDefinition.getPlayerView(done, id)).toMatchObject({
        votes: { [P1]: P1, [P2]: P1 }, revealedRoles: vote.roles,
        result: { winner: "nyamens", reason: "correct-arrest" },
      });
    }
  });

  it.each([
    ["assassin", P1, "逮捕"],
    ["nyamens", "none", "アサシンはおらず"],
  ] as const)("投票での勝利を修理完了と記録しない（%s、投票先 %s）", (role, target, reason) => {
    const vote = makeDrawState({ phase: "vote", roles: { [P1]: role, [P2]: "nyamens" }, votes: { [P1]: target } });
    const done = nyaMensDefinition.applyMove(vote, { type: "vote", target }, P2);
    const log = nyaMensDefinition.getLogEntries!(
      nyaMensDefinition.getPlayerView(vote, P1), nyaMensDefinition.getPlayerView(done, P1),
    );
    expect(log[0].message).toContain(reason);
    expect(log[0].tag).not.toBe("修理完了");
  });
});

describe("出目の表示", () => {
  it.each([1, 6])("箱が空のときの出目%iを焼却・回収として記録しない", roll => {
    const runtime = { ...fixedRuntime(1), random: () => (roll - 1) / 6 };
    for (const drawPile of [[10], []]) {
      const state = makeDrawState({
        phase: "dice-roll", hands: { [P1]: [1, 2, 3], [P2]: [4, 5, 6] }, drawPile,
      });
      const next = nyaMensDefinition.applyMove(state, { type: "roll-dice" }, P1, runtime);
      const before = nyaMensDefinition.getPlayerView(state, P2);
      const after = nyaMensDefinition.getPlayerView(next, P2);
      const log = nyaMensDefinition.getLogEntries!(before, after);
      expect(log[0].tag).toBe(drawPile.length ? "追加補充" : "山札切れ");
      expect(nyaMensDefinition.getLogEntries!(after, after)).toEqual([]);
    }
  });
});
