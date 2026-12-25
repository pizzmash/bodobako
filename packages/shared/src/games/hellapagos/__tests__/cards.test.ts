import { expect, it } from "vitest";
import { table } from "./table.js";
import { keyOf } from "../state.js";
import { hellapagosDefinition as game } from "../definition.js";
import { hellapagosOptions } from "../options.js";

it("24–26,38 銃撃を防ぐと指名は継続。2発目の被弾で射手へ全手札と銃が移る", () => {
  const t = table(4, ["gun", "bullet", "bullet"], ["gun", "shield", "axe", "bullet"], ["shield"]);
  t.use(1, "axe", "equip");
  t.use(1, "gun", "equip");
  t.ration(3, 4);
  t.advance();
  t.vote(1, 0, 0, 0);
  t.use(0, "bullet", "shoot", [1]);
  const old = t.move({ type: "takeHit" });
  expect(t.valid(2, { type: "give", keys: [keyOf(t.s, 2, "shield")], target: 1 })).toBe(false);
  expect(t.valid(1, { type: "use", mode: "shoot", key: keyOf(t.s, 1, "bullet"), targets: [0] })).toBe(false);
  const snapshot = t.view(1);
  t.reload();
  expect(t.view(1)).toEqual(snapshot);
  t.use(1, "shield", "block");
  expect(t.b.nominee).toBe(0);
  t.use(0, "bullet", "shoot", [1]);
  expect(game.validateMove(t.s, old, "B")).toBe(false);
  t.send(1, { type: "takeHit" });
  expect(t.view(0).hand.map((c) => c.kind)).toEqual(["bullet", "gun"]);
  expect(t.view(0).equipment[0]).toEqual(["gun"]);
  expect(t.b.phase).toBe("dusk");
});

it("27 左隣から交互に分配する", () => {
  const t = table(4, [], ["gun", "axe", "game", "key", "brush", "pants"]);
  t.use(1, "gun", "equip");
  t.use(1, "axe", "equip");
  t.ration(3, 4);
  t.advance();
  t.vote(1, 0, 1, 1);
  t.send(1, { type: "concede" });
  expect(t.view(1).counts).toEqual([2, 0, 3, 0]);
  expect(t.s.discard.map((c) => c.kind)).toEqual(["axe"]);
});

it("28 睡眠薬は可能な限り別々の人から1枚ずつ", () => {
  const t = table(4, ["pills"], ["gun"], ["axe"], ["plank"]);
  const old = t.view(1).hand[0].key;
  t.use(0, "pills", "play", [1, 2, 3]);
  expect(t.view(0).hand.map((c) => c.kind)).toEqual(["gun", "axe", "plank"]);
  expect(t.view(0).hand[0].key).not.toBe(old);
  expect(t.view(0).counts).toEqual([3, 0, 0, 0]);
});

it("29,30 個人の確認はスナップショット。閉じたら再配信しない", () => {
  const t = table(3, ["scope", "barometer", "light"], ["ticket"]);
  t.b.leader = 1;
  t.use(0, "scope", "play", [1]);
  t.use(0, "barometer");
  t.use(0, "light");
  const seen = t.view(0).peeks;
  expect(seen[0].cards).toEqual(["ticket"]);
  expect(seen[1].weather).toEqual([2, 3]);
  expect(seen[2].cards).toEqual(t.s.deck.slice(0, 3).map((c) => c.kind));
  t.advance();
  t.act(1, "search");
  t.reload();
  expect(t.view(0).peeks).toEqual(seen);
  expect(t.view(1).hand[1].kind).toBe(seen[2].cards![0]);
  expect(JSON.stringify(t.view(2))).not.toMatch(/ticket|当選券|serial|deck|hands/);
  t.send(0, { type: "closePeek", id: seen[0].id });
  expect(t.view(0).peeks).toHaveLength(2);
});

it("31,32 不用品は交換のみ。提案中は枚数だけ、移動後は古い操作を拒否", () => {
  const t = table(3, ["game", "pants", "brush", "key", "ticket", "plank"], ["bottle"]);
  for (const card of t.view(0).hand.slice(0, 5)) expect(hellapagosOptions(t.view(0), card)).toEqual([]);
  const key = keyOf(t.s, 0, "plank");
  t.send(0, { type: "trade", keys: [key], requested: 1, target: 1 });
  const { id } = t.view(1).trades[0];
  expect(t.view(1).trades[0].keys).toBeUndefined();
  expect(t.view(2).trades).toEqual([]);
  t.use(0, "plank");
  const keys = [keyOf(t.s, 1, "bottle")];
  expect(t.valid(1, { type: "accept", keys, id })).toBe(false);
  t.send(0, { type: "trade", keys: t.view(0).hand.map((c) => c.key), requested: 1, target: 1 });
  t.send(1, { type: "accept", id: t.view(1).trades[0].id, keys });
  expect(t.view(0).counts).toEqual([1, 5, 0]);
  expect(t.view(1).trades).toEqual([]);
});

it("33 今日の死者のみ数え、翌朝の復活では装備も手札も返さない", () => {
  const t = table(4, ["gun", "bullet", "bullet", "bbq", "doll", "clock"], ["axe"]);
  t.use(0, "clock", "play", [1]);
  for (const i of [1, 2]) {
    t.use(0, "bullet", "shoot", [i]);
    t.send(i, { type: "takeHit" });
  }
  t.ration(2, 2);
  t.use(0, "bbq");
  expect(t.b.food).toBe(4);
  t.advance();
  t.use(0, "doll", "play", [1]);
  expect(t.b.leader).toBe(0);
  expect(t.view(1).hand).toEqual([]);
  t.advance();
  expect(t.b.turns).toEqual([0, 1, 3]);
});

it("40,45 古い対戦、重複・不正な操作の拒否", () => {
  const t = table(3, ["bottle"], ["bullet"]);
  const m = t.move({ type: "advance" });
  expect(game.validateMove(table(3).s, m, "A")).toBe(false);
  const k = keyOf(t.s, 0, "bottle");
  expect(t.valid(0, { type: "trade", keys: [k, k], target: 1, requested: 1 })).toBe(false);
  expect(t.valid(1, { type: "use", key: k, mode: "share", targets: [] })).toBe(false);
  t.ration(2, 3);
  t.advance();
  expect(t.valid(0, { type: "vote", target: 0 })).toBe(false);
  t.vote(1);
  expect(t.valid(0, { type: "vote", target: 2 })).toBe(false);
  expect(game.parseMove!({ ...m, type: "act", action: "chop", extra: 0.5 })).toBeNull();
  expect(game.parseMove!({ ...m, type: "use", key: k, mode: "save", targets: [1, 1] })).toBeNull();
});

it("在庫0で断念後の譲渡は再確認。複数人用の札の余りは全員確保時に共有へ", () => {
  const t = table(4, ["coconut"], ["bottle", "bottle"]);
  t.ration(0, 4);
  t.advance();
  t.send(2, { type: "concede" });
  t.send(1, { type: "give", keys: [keyOf(t.s, 1, "bottle")], target: 2 });
  expect(t.b.conceded).toEqual([]);
  t.use(1, "bottle", "save", [1]);
  t.use(2, "bottle", "save", [2]);
  t.use(0, "coconut", "save", [0, 3]);
  expect(t.b.water).toBe(1);
  expect(t.b.phase).toBe("dusk");
});

it("在庫0で人数分より少なく救済すると残りを共有へ加えない", () => {
  const t = table(4, ["coconut"]);
  t.ration(0, 4);
  t.use(0, "coconut", "save", [0, 1]);
  expect(t.b.secured.water).toEqual([0, 1]);
  expect(t.b.water).toBe(0);
  expect(t.b.phase).toBe("individual");
});

it("予約札の譲渡は予約だけを解除する。移動前のキーは使えない", () => {
  const t = table(3, ["dirty"]);
  t.dusk(2, 3, 3, false);
  t.use(0, "dirty", "reserve");
  const old = keyOf(t.s, 0, "dirty");
  t.send(0, { type: "give", target: 1, keys: [old] });
  expect(t.view(2).reserved.water).toBe(0);
  expect(t.valid(1, { type: "use", key: old, mode: "reserve", targets: [] })).toBe(false);
  t.advance();
  expect(t.b.day).toBe(2);
  expect(t.b.seats[0].recoverDay).toBeNull();
});

it("投票中の装備は未開票ならやり直し、開票済みなら次回に有効", () => {
  const t = table(4, ["club"], [], [], ["orb"]);
  t.ration(2, 3);
  t.advance();
  t.vote(1);
  t.use(3, "orb", "equip");
  expect(t.b.round).toBe(2);
  expect(t.b.ballot?.submitted).toEqual([]);
  expect(t.b.log.some((e) => e.message.includes("番席へ"))).toBe(false);
  t.vote(1, 0, 0);
  t.use(0, "club", "equip");
  expect(t.b.ballot?.double).toBeNull();
  t.send(3, { type: "vote", target: 2 });
  expect(t.b.nominee).toBe(0);
  expect(t.b.log.filter((e) => e.message.includes("番席へ"))).toHaveLength(4);
});
