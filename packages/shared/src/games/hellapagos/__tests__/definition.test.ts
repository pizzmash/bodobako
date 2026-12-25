import { afterEach, expect, it, vi } from "vitest";
import { getAllGames, getGameDefinition, resolveStoredGameId } from "../../index.js";
import { hellapagosDefinition as game } from "../definition.js";
import { active, pending } from "../common.js";
import { createInitialState } from "../state.js";
import { table } from "./table.js";

afterEach(() => {
  vi.restoreAllMocks();
});

it("ヘルパゴスは1件だけ登録し、保存済みの旧IDは新しいIDに読み替える", () => {
  expect(getAllGames().filter((g) => g.name === "ヘルパゴス")).toEqual([game]);
  expect(game.id).toBe("hellapagos");
  expect(getGameDefinition("hellapagos")).toBe(game);
  expect(resolveStoredGameId("mujinto")).toBe(game.id);
  expect(resolveStoredGameId("hellapagos")).toBe(game.id);
  expect(resolveStoredGameId("coyote")).toBe("coyote");
});

it("01–02 初期表・天候", () => {
  for (let n = 2; n <= 13; n++) {
    const create = () => createInitialState(Array.from({ length: n }, (_, i) => String(i)));
    if (n === 2 || n === 13) {
      expect(create).toThrow();
      continue;
    }
    const s = create();
    expect(s.board.food).toBe([5, 7, 8, 10, 12, 13, 15, 16, 18, 20][n - 3]);
    expect(s.board.water).toBe(n * 2);
    expect(s.hands.every((h) => h.length === (n > 8 ? 3 : 4))).toBe(true);
    expect(s.deck).toHaveLength(54 - n * (n > 8 ? 3 : 4));
    expect(s.weather.slice(0, 6)).not.toContain("storm");
    expect(s.weather.sort()).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, "storm"]);
  }
  const random = vi.spyOn(Math, "random");
  random.mockReturnValue(0.999);
  expect(tableWeather().indexOf("storm")).toBe(11);
  for (let n = 0; n < 64; n++) random.mockReturnValueOnce(0.99);
  random.mockReturnValueOnce(0);
  expect(tableWeather().indexOf("storm")).toBe(6);
  function tableWeather() {
    return createInitialState(["a", "b", "c"]).weather;
  }
});

it("3人・仕様書の4日間を通して全員が同時に脱出する", () => {
  const t = table(3);
  const hands = t.s.hands;
  const all = [...hands, t.s.deck];
  const source = all.find((h) => h.some((c) => c.kind === "plank"))!;
  const pos = source.findIndex((c) => c.kind === "plank");
  [hands[1][0], source[pos]] = [source[pos], hands[1][0]];
  const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
  const days = [
    ["water", "fish", "chop"],
    ["chop", "water", "fish"],
    ["chop", "chop", "fish"],
    ["water", "water", "fish"],
  ] as const;
  days.forEach((actions, d) => {
    t.advance();
    if (d === 2) t.use(1, "plank");
    actions.forEach((a, j) => {
      const i = (3 - d + j) % 3;
      if (a === "fish")
        random
          .mockReturnValueOnce(d === 0 || d === 3 ? 0 : 0.99)
          .mockReturnValueOnce(d === 0 || d === 3 ? 0.99 : 0);
      t.act(i, a, a === "chop" ? 2 : 0);
      t.advance();
    });
    t.advance();
    expect([t.b.water, t.b.food, t.b.rafts, t.b.wood]).toEqual(
      [
        [5, 5, 0, 3],
        [5, 4, 1, 0],
        [2, 3, 3, 0],
        [3, 3, 3, 0],
      ][d],
    );
    t.advance();
  });
  expect(game.getResult!(t.s)).toEqual({
    reason: "通常出航",
    winners: ["A", "B", "C"],
    ranking: ["A", "B", "C"],
  });
  expect(t.s.deck).toHaveLength(42);
  expect(t.s.hands[1]).toHaveLength(3);
  expect(t.b.skies).toHaveLength(4);
});

it.each([0, 2, "storm"] as const)("03 水筒で雨量を倍にする %s", (sky) => {
  const t = table(3, ["flask"]);
  t.s.weather[0] = sky;
  t.b.water = 35;
  t.advance();
  t.use(0, "flask", "equip");
  t.act(0, "water");
  expect(t.b.water).toBe(sky ? 36 : 35);
});

it("04 釣り竿は戻さず2個引く。黒も安全", () => {
  const t = table(3, ["rod"]);
  t.advance();
  t.use(0, "rod", "equip");
  vi.spyOn(Math, "random").mockReturnValueOnce(0).mockReturnValueOnce(0.2).mockReturnValue(0.99);
  t.act(0, "fish");
  expect(t.b.food).toBe(10);
  expect(active(t.b, 0)).toBe(true);
});

it("05–07,38 伐採の抽選と木材・いかだをまとめて確定。解毒は他人からも可能", () => {
  const t = table(3, ["axe"], ["venom"]);
  t.advance();
  t.use(0, "axe", "equip");
  t.b.wood = 5;
  expect(t.valid(0, { type: "act", action: "chop", extra: 6 })).toBe(false);
  vi.spyOn(Math, "random").mockReturnValue(0);
  t.act(0, "chop", 5);
  expect(t.b.rafts).toBe(0);
  expect(t.valid(0, { type: "advance" })).toBe(false);
  t.use(1, "venom", "offerVenom");
  const before = t.view(0);
  t.reload();
  expect(t.view(0)).toEqual(before);
  t.send(0, { type: "acceptVenom" });
  expect([t.b.wood, t.b.rafts, t.b.phase]).toEqual([5, 0, "rest"]);
  t.advance();
  t.act(1, "chop");
  expect([t.b.wood, t.b.rafts]).toEqual([0, 1]);
});

it("斧と追加5本で木材7本分。上限は12枚", () => {
  const t = table(3, ["axe"]);
  t.b.wood = 5;
  t.b.rafts = 11;
  t.advance();
  t.use(0, "axe", "equip");
  vi.spyOn(Math, "random").mockReturnValue(0.99);
  t.act(0, "chop", 5);
  expect([t.b.wood, t.b.rafts]).toEqual([0, 12]);
});

it("08 Pendulum は追加行動を縛らない", () => {
  const t = table(3, ["coffee"], ["pendulum"]);
  t.advance();
  t.use(1, "pendulum", "play", [], "water");
  t.use(0, "coffee");
  expect(t.valid(0, { type: "act", action: "fish", extra: 0 })).toBe(false);
  t.act(0, "water");
  t.act(0, "fish");
  expect(t.b.phase).toBe("rest");
  t.advance();
  expect(pending(t.b)).toEqual([1]);
});

it("09 リーダーを撃っても手番は変えず、翌朝さらに右へ", () => {
  const t = table(4, [], [], ["gun", "bullet"]);
  t.advance();
  t.act(0, "water");
  t.advance();
  t.use(2, "bullet", "shoot", [0]);
  t.send(0, { type: "takeHit" });
  expect(t.b.leader).toBe(3);
  expect(t.b.turns).toEqual([1, 2, 3]);
  for (const i of [1, 2, 3]) {
    t.act(i, "fish");
    t.advance();
  }
  t.advance();
  t.advance();
  expect(t.b.leader).toBe(2);
});

it("10 追加行動を失い、翌日休んで配給前に回復", () => {
  const t = table(3, ["coffee", "axe"]);
  t.advance();
  t.use(0, "coffee");
  t.use(0, "axe", "equip");
  vi.spyOn(Math, "random").mockReturnValue(0);
  t.act(0, "chop", 5);
  t.send(0, { type: "takeHit" });
  expect(t.b.wood).toBe(2);
  expect(active(t.b, 0)).toBe(false);
  for (const i of [1, 2]) {
    t.act(i, "water");
    t.advance();
  }
  t.advance();
  t.advance();
  t.advance();
  expect(t.b.turns).toEqual([2, 1]);
  for (const i of [2, 1]) {
    t.act(i, "fish");
    t.advance();
  }
  expect(active(t.b, 0)).toBe(true);
});
