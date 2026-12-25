import { expect, it } from "vitest";
import { table } from "./table.js";
import { getRanking } from "../logic.js";
import { living, pending } from "../common.js";
import { hellapagosDefinition as game } from "../definition.js";

it("11,43 確保済みでも投票できる。確保済みの人を撃っても指名は残る", () => {
  const t = table(5, ["bottle"], ["gun", "bullet"]);
  t.ration(3, 4);
  t.advance();
  t.vote(1, 0, 0, 0, 0);
  t.use(0, "bottle", "save", [0]);
  expect(t.b.ballot!.candidates).toEqual([1, 2, 3, 4]);
  expect(t.b.ballot!.voters).toContain(0);
  t.vote(1, 2, 1, 1, 1);
  t.use(1, "gun", "shoot", [0]);
  t.send(0, { type: "takeHit" });
  expect(t.b.nominee).toBe(1);
  t.send(1, { type: "concede" });
  expect([t.b.water, t.b.food]).toEqual([0, 1]);
});

it("12 水で救済しても食料の投票で候補に戻る", () => {
  const t = table(4, ["sandwich"], ["bottle"]);
  t.ration(3, 3);
  t.advance();
  t.vote(1, 0, 0, 0);
  t.use(1, "bottle", "save", [0]);
  expect(t.b.need).toBe("food");
  t.advance();
  t.vote(1, 0, 0, 0);
  t.use(0, "sandwich", "save", [0]);
  expect(t.b.phase).toBe("dusk");
  expect(living(t.b)).toHaveLength(4);
});

it("13 食料不足で脱落しても配った水は戻らない", () => {
  const t = table();
  t.ration(6, 3);
  t.advance();
  t.vote(2, 2, 0, 2);
  t.send(2, { type: "concede" });
  expect([t.b.water, t.b.food]).toEqual([2, 0]);
});

it("14 一斉脱落の遺品は生き残った席だけへ", () => {
  const t = table(4, ["bottle"], ["dirty"], ["bottle"], ["bottle"]);
  t.ration(0, 2);
  t.use(0, "bottle", "save", [0]);
  t.advance();
  t.use(1, "dirty", "save", [1]);
  t.send(2, { type: "concede" });
  t.send(3, { type: "concede" });
  expect(living(t.b)).toEqual([0, 1]);
  expect(t.b.seats[1].recoverDay).toBe(2);
  expect(t.view(0).counts).toEqual([2, 0, 0, 0]);
  expect(t.b.food).toBe(0);
});

it("15–17 在庫ちょうど、フードミル、救済の余り", () => {
  const t = table(4, ["mill"]);
  t.ration(2, 6);
  t.use(0, "mill", "share");
  expect([t.b.water, t.b.food, t.b.phase]).toEqual([0, 0, "dusk"]);
  const u = table(5, ["sardines"], ["coconut"]);
  u.b.food = 4;
  u.use(0, "sardines", "share");
  u.ration(3, u.b.food);
  u.advance();
  u.vote(1, 0, 0, 0, 0);
  u.use(1, "coconut", "save", [0]);
  expect([u.b.water, u.b.food, u.b.phase]).toEqual([1, 1, "dusk"]);
});

it("18 マヒ中は本人分だけ。マッチ箱があれば共有できる", () => {
  const t = table(4, ["rotten"], ["matches", "dirty"]);
  t.b.seats[0].recoverDay = 2;
  t.use(1, "dirty", "safeShare");
  expect(t.s.discard).toHaveLength(2);
  t.ration(4, 3);
  t.advance();
  for (const i of [1, 2, 3]) t.send(i, { type: "vote", target: 0 });
  t.use(0, "rotten", "save", [0]);
  expect(t.b.seats[0].recoverDay).toBe(2);
  expect(t.b.phase).toBe("dusk");
});

it("19,38 通常票を開くまで水晶玉にも見せない。棍棒は2票", () => {
  const t = table(4, ["club"], [], [], ["orb"]);
  t.use(0, "club", "equip");
  t.use(3, "orb", "equip");
  t.ration(3, 4);
  t.advance();
  t.vote(1, 0);
  const snapshot = t.view(0);
  t.reload();
  expect(t.view(0)).toEqual(snapshot);
  expect(snapshot.myVote).toBe(1);
  expect(t.view(3).myVote).toBeNull();
  expect(t.view(3).board.ballot!.revealed).toEqual({});
  expect(t.valid(3, { type: "vote", target: 1 })).toBe(false);
  t.send(2, { type: "vote", target: 0 });
  expect(t.view(3).board.ballot!.revealed).toEqual({ 0: 1, 1: 0, 2: 0 });
  t.send(3, { type: "vote", target: 1 });
  expect(t.b.nominee).toBe(1);
});

it("20,21 同票はリーダーが決定。ほら貝で再投票", () => {
  const t = table(4, [], ["shell"]);
  t.ration(3, 4);
  t.advance();
  t.vote(1, 0, 1, 0);
  expect(t.b.ballot?.tied).toEqual([0, 1]);
  expect(t.valid(0, { type: "decide", target: 2 })).toBe(false);
  t.send(0, { type: "decide", target: 1 });
  t.send(1, { type: "help" });
  t.use(1, "shell");
  expect(t.b.leader).toBe(1);
  expect(t.b.ballot?.candidates).toEqual([0, 2, 3]);
  expect(t.b.ballot?.submitted).toEqual([]);
  expect(t.b.nominee).toBeNull();
});

it("22 全員がマヒしてもリーダーが裁定できる", () => {
  const t = table(3);
  t.b.seats.forEach((p) => (p.recoverDay = 2));
  t.ration(2, 2);
  t.advance();
  expect(t.b.ballot?.tied).toEqual([0, 1, 2]);
  t.send(0, { type: "decide", target: 0 });
  t.send(0, { type: "concede" });
  expect(t.b.phase).toBe("dusk");
});

it("23 射撃の死者はフルーツバスケットで戻さない", () => {
  const t = table(4, ["gun", "bullet", "basket"], ["key"]);
  t.b.seats[1].recoverDay = 2;
  t.ration(3, 1);
  t.advance();
  for (const i of [0, 2, 3]) t.send(i, { type: "vote", target: 1 });
  t.send(1, { type: "concede" });
  t.use(0, "bullet", "shoot", [2]);
  t.send(2, { type: "takeHit" });
  t.use(0, "basket");
  expect(living(t.b)).toEqual([0, 1, 3]);
  expect(t.b.seats[1].recoverDay).toBe(2);
  expect([t.b.water, t.b.food, t.b.phase, t.view(0).counts[1]]).toEqual([0, 0, "dusk", 0]);
});

it("34,35 定員・水・食料は毎回再計算し、マヒ中の人も乗船する", () => {
  const t = table(4, ["bottle"]);
  t.dusk(2, 3, 3);
  t.advance();
  expect(t.b.need).toBe("rafts");
  t.advance();
  t.vote(1, 0, 1, 1);
  t.send(1, { type: "concede" });
  expect(t.b.need).toBe("water");
  t.use(0, "bottle", "share");
  expect(t.b.outcome).toEqual({ reason: "嵐で出航", escaped: [0, 2, 3] });
  expect(getRanking(t.s)).toEqual(["A", "C", "D", "B"]);
  const u = table(3);
  u.b.seats[2].recoverDay = 2;
  u.dusk(2, 2, 2);
  u.advance();
  u.advance();
  u.vote(1, 0);
  u.send(0, { type: "decide", target: 0 });
  u.send(0, { type: "concede" });
  expect(u.b.outcome?.escaped).toEqual([1, 2]);
});

it.each([true, false])("36 最後の1人、腐った魚を使うか %s", (save) => {
  const t = table(3, ["rotten"]);
  t.dusk(1, 0, 1);
  for (const i of [1, 2]) t.b.seats[i].death = { day: 1, reason: "射撃" };
  t.advance();
  if (save) t.use(0, "rotten", "save", [0]);
  else t.advance();
  expect(t.b.outcome?.reason).toBe(save ? "嵐で出航" : "嵐で出航失敗");
  expect(t.b.outcome?.escaped).toEqual(save ? [0] : []);
});

it("37 誰も残らなければ引き分けにしない", () => {
  const t = table(3);
  t.ration(0, 0);
  t.advance();
  for (const i of [0, 1, 2]) t.send(i, { type: "concede" });
  expect(game.getResult!(t.s)).toEqual({ reason: "全滅", winners: [], ranking: null });
});

it("41 水晶玉を撃ったら再投票。42 同票中に補給して終了", () => {
  const t = table(4, ["gun", "bullet"], [], [], ["orb"]);
  t.use(3, "orb", "equip");
  t.ration(2, 5);
  t.advance();
  t.vote(1, 0, 0);
  const old = t.move({ type: "vote", target: 0 });
  t.use(0, "bullet", "shoot", [3]);
  t.send(3, { type: "takeHit" });
  expect(pending(t.b)).toEqual([0, 1, 2]);
  expect(t.s.votes).toEqual({});
  expect(game.validateMove(t.s, old, "D")).toBe(false);
  const u = table(4, [], [], ["bottle"]);
  u.ration(3, 4);
  u.advance();
  u.vote(1, 0, 1, 0);
  u.use(2, "bottle", "share");
  expect(u.b.phase).toBe("dusk");
  expect(u.valid(0, { type: "decide", target: 0 })).toBe(false);
});

it.each([true, false])("44 予約は出航するときだけ消費 %s", (success) => {
  const t = table(3, ["dirty"]);
  t.dusk(2, success ? 3 : 2, 3, false);
  t.use(0, "dirty", "reserve");
  expect(t.view(1).reserved.water).toBe(1);
  expect(t.view(1).reservations).toEqual([]);
  t.advance();
  expect(t.b.seats[0].recoverDay).toBe(success ? 2 : null);
  expect(t.s.hands[0]).toHaveLength(success ? 0 : 1);
  expect(t.view(0).reserved.water).toBe(0);
});

it("46 行動できる人がいない嵐も、配給前に回復する", () => {
  const t = table(4);
  t.b.seats.forEach((p) => (p.recoverDay = 1));
  t.s.weather[0] = "storm";
  t.b.water = 3;
  t.advance();
  expect(t.b.phase).toBe("camp");
  t.advance();
  t.advance();
  expect(pending(t.b)).toEqual([0, 1, 2, 3]);
});
