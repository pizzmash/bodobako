import { describe, expect, it } from "vitest";
import { quacksDefinition as game } from "../definition.js";
import { end, placements, redPlan, result, type Chip, type Edition } from "../public.js";
import { move, options, play, pull, round, view } from "./helpers.js";

describe("調合と薬ビン", () => {
  it("T01〜03　白7から引く・停止・薬ビンを選べる。白8の原因は残り、以前の白は戻せない", () => {
    const start = round();
    expect(options(start)).toEqual(["draw"]);
    const s = pull(start, 0, "白3", "白2", "白2");
    expect(s.seats[0].pot.map((t) => t.pos)).toEqual([3, 5, 7]);
    expect(s.seats[0].white).toBe(7);
    expect(options(s)).toEqual(["draw", "bottle", "stop"]);
    const useBottle = move(s, 0, "bottle");
    const burst = pull(s, 0, "白1");
    expect(burst.seats[0]).toMatchObject({ white: 8, stopped: "バースト", bottle: true });
    expect(end(burst.seats[0])).toBe(8);
    expect(result(burst.seats[0])).toMatchObject({ pos: 9, ruby: true });
    expect(game.validateMove(burst, useBottle, "a")).toBe(false);
    const t = play(s, 0, "bottle");
    expect(t.seats[0]).toMatchObject({ white: 5, bagSize: 7, bottle: false });
    expect(end(t.seats[0])).toBe(5);
    expect(options(t)).toEqual(["draw", "stop"]);
    expect(game.validateMove(t, move(t, 0, "bottle"), "a")).toBe(false);
    expect(game.parseMove({ ...useBottle, index: 1 })).toBeNull();
  });

  it("T04　黄で直前の白3だけ返却。黄の位置と満杯のビンは維持", () => {
    const s = round(24, 2, (t) => t.hidden[0].bag.push("黄2"));
    const t = play(pull(s, 0, "白2", "白3", "黄2"), 0, "use");
    expect(t.seats[0].pot.map((p) => p.pos)).toEqual([2, 7]);
    expect(t.seats[0]).toMatchObject({ white: 2, bottle: true });
    expect(t.hidden[0].bag).toContain("白3");
    expect(options(t)).toEqual(["draw", "stop"]);
  });

  it("T05・06　赤は鍋全体のオレンジ、または直前の白の印刷値で進む", () => {
    const s = round(24, 2, (t) => t.hidden[0].bag.push("橙1", "橙1"));
    const draw: Chip[] = [];
    for (const steps of [2, 3, 3, 4]) {
      const t = pull(s, 0, ...draw);
      expect(placements(t.board, t.seats[0], "赤2").at(-1)?.steps).toBe(steps);
      draw.push("橙1", "白1");
    }
    s.board.settings.books.赤 = 3;
    s.hidden[0].bag.push("赤1", "赤1");
    let t = pull(s, 0, "白3", "赤1");
    expect(options(t)).toEqual(["4", "7"]);
    t = pull(play(t, 0, "7"), 0, "赤1");
    expect(end(t.seats[0])).toBe(8);
    expect(view(t).prompt?.kind).toBe("draw");
  });

  it("T07　黄の倍率→赤の加算。白1は何歩でも白1、戻しても倍率は復活しない", () => {
    const s = round(24, 2, (t) => {
      Object.assign(t.board.settings.books, { 赤: 4, 黄: 2 });
      t.hidden[0].bag.push("赤1", "赤1", "黄1");
    });
    let t = pull(s, 0, "赤1", "赤1", "黄1", "白1");
    expect(options(t)).toEqual(["4", "5", "6"]);
    expect(view(t).prompt?.options[1].label).toContain("黄×2");
    t = play(t, 0, "6");
    expect(t.seats[0]).toMatchObject({ white: 1, double: false });
    t = pull(play(t, 0, "bottle"), 0, "白1");
    expect(options(t)).toEqual(["4", "5"]);
  });

  it("T08　黄の本4の補正は最初の3枚だけ。辞退した黄も枚数に含む", () => {
    const s = round(24, 2, (t) => {
      t.board.settings.books.黄 = 4;
      t.hidden[0].bag.push("黄1", "黄1", "黄1", "黄1");
    });
    const second = pull(play(pull(s, 0, "黄1"), 0, "1"), 0, "黄1");
    expect(options(second)).toEqual(["2", "4"]);
    let t = s;
    for (const pos of ["2", "5", "9"]) t = play(pull(t, 0, "黄1"), 0, pos);
    expect(pull(t, 0, "黄1").seats[0].pot.map((p) => p.steps)).toEqual([2, 3, 4, 1]);
  });

  it.each([24, 11])("T09　黄の本3は上限だけを変え、9まで。カード番号 %i", (card) => {
    let s = round(card, 2, (t) => {
      t.board.settings.books.黄 = 3;
      t.hidden[0].bag.push("黄1", "黄2", "黄4");
    });
    const limits = [s.seats[0].limit];
    for (const chip of ["黄1", "黄2", "黄4"] as const) {
      s = pull(s, 0, chip);
      if (view(s).prompt?.kind === "limit") s = play(s, 0, "use");
      limits.push(s.seats[0].limit);
    }
    expect(limits).toEqual(card === 11 ? [9, 9, 9, 9] : [7, 8, 8, 9]);
    s = pull(s, 0, "白3", "白2", "白2", "白1", "白1");
    expect(s.seats[0].stopped).toBeNull();
    expect(pull(s, 0, "白1").seats[0].stopped).toBe("バースト");
  });

  it("T10　青の連鎖では不採用の候補を戻した後で次を抽出", () => {
    let s = round(24, 2, (t) => {
      t.hidden[0].bag = ["青4", "白3", "青1"];
    });
    s = play(pull(s, 0, "青4"), 0, "use");
    expect(view(s).candidates).toEqual(["白3", "青1"]);
    expect(game.validateMove(s, move(s, 0, "2"), "a")).toBe(false);
    s = play(play(s, 0, "1"), 0, "use");
    expect(view(s).candidates).toEqual(["白3"]);
    s = play(s, 0, "pass");
    expect(s.seats[0]).toMatchObject({ white: 0, bagSize: 1, draws: 1, landed: 2 });
    expect(end(s.seats[0])).toBe(5);
  });

  it("T11　青の保護は加算せず、最後の1回のバーストはAなし、D・E両方", () => {
    let s = round(24, 2, (t) => {
      t.board.settings.books.青 = 2;
      t.hidden[0].bag.push("青4", "青2");
    });
    s = play(pull(s, 0, "白2", "白2", "青4"), 0, "use");
    s = pull(s, 0, "青2");
    expect(s.seats[0].shield).toBe(3);
    s = pull(s, 0, "白1", "緑1", "白3");
    expect(s.seats[0]).toMatchObject({ shield: 0, stopped: "バースト", protected: true, white: 8 });
    s = play(pull(s, 1, "白1"), 1, "stop");
    expect(s.queue).toEqual([{ seat: 1, kind: "roll" }]);
    s = play(play(s, 1, "roll"), 0, "pass");
    expect(s.seats[0].rights).toBe("DE");
    expect(view(s).prompt?.kind).toBe("buy");
  });

  it.each([3, 4] as Edition[])("T12　青の本%iの着地効果とその次の判定を分離", (edition) => {
    let s = round(24, 2, (t) => {
      t.seats[0].drop = 1;
      t.board.settings.books.青 = edition;
      t.hidden[0].bag.push("青4");
    });
    s = play(pull(s, 0, "青4"), 0, "use");
    expect(s.seats[0]).toMatchObject(edition === 3 ? { rubies: 2, score: 0 } : { rubies: 1, score: 4 });
    expect(result(s.seats[0])).toMatchObject({ pos: 6, ruby: false });
  });
});
describe("停止処理と終点", () => {
  it("同じ合図で青の本3を使うときは、操作の早さによらず開始席から順にルビーを受け取る", () => {
    let s = round(21, 2, (t) => {
      t.board.settings.simultaneous = true;
      t.board.settings.books.青 = 3;
      t.board.rubies = 1;
      for (const p of t.seats) {
        p.drop = 1;
        t.hidden[p.index].bag.unshift("青4");
      }
    });
    s = play(play(s, 1, "draw"), 0, "draw");
    const ticket = view(s, 0).ticket;
    s = play(s, 1, "use");
    expect(view(s, 0).ticket).toEqual(ticket);
    expect(s.board.rubies).toBe(1);
    expect(s.seats[1].active).toBe(false);
    const both = play(s, 0, "use");
    expect(both.seats.map((p) => p.provisionalRubies)).toEqual([1, 0]);
    expect(both.board.signal).toBe(2);
    const one = play(s, 0, "pass");
    expect(one.seats.map((p) => p.provisionalRubies)).toEqual([0, 1]);
    expect(one.board.rubies).toBe(0);
  });

  it("保留の赤の倍率は着地が変わる場合だけ。重複と終点後の追加は確定できない", () => {
    let s = round(24, 2, (t) => {
      Object.assign(t.board.settings.books, { 赤: 2, 黄: 2 });
      t.seats[0].drop = 48;
      t.seats[0].red = ["赤1", "赤1", "赤4"];
      t.hidden[0].bag.push("黄1");
    });
    s = play(pull(s, 0, "黄1"), 0, "stop");
    s = play(pull(s, 1, "橙1"), 1, "stop");
    const attempt = (indices: number[]) => move(s, 0, { type: "reds", indices, double: true });
    for (const invalid of [[], [2], [1, 1], [1, 2, 0]]) expect(game.validateMove(s, attempt(invalid), "a")).toBe(false);
    const t = play(s, 0, { type: "reds", indices: [1, 0], double: true });
    expect(t.seats[0].pot.map((item) => item.pos)).toEqual([49, 51, 52]);
    expect(t.seats[0].red).toEqual(["赤4"]);
  });

  it("T13　#52に届けば超過歩数は比較しない。両者が木べらなら同じ権利", () => {
    let s = round(24, 2, (t) => {
      t.seats[0].drop = 51;
      t.seats[1].drop = 50;
      t.hidden[0].bag.push("緑4");
      t.hidden[1].bag.push("緑2");
    });
    s = pull(pull(s, 0, "緑4"), 1, "緑2");
    expect(s.seats.map((p) => [end(p), p.dicePos, p.stopped])).toEqual([
      [52, 53, "満杯"],
      [52, 53, "満杯"],
    ]);
    expect(s.queue).toEqual([
      { seat: 0, kind: "roll" },
      { seat: 1, kind: "roll" },
    ]);
  });

  it("T14　保留は黄の倍率を消費せず、薬ビンの権利は消える", () => {
    const s = round(24, 2, (t) => {
      Object.assign(t.board.settings.books, { 赤: 2, 黄: 2 });
      t.hidden[0].bag.push("黄1", "赤2", "緑2");
    });
    expect(options(pull(s, 0, "白2", "赤2"))).not.toContain("bottle");
    let t = pull(s, 0, "黄1", "赤2", "緑2");
    expect(options(t)).toEqual(["3", "5"]);
    t = play(play(t, 0, "5"), 0, "stop");
    t = play(pull(t, 1, "白1"), 1, "stop");
    const order = { type: "reds", indices: [0], double: false } as const;
    expect(game.validateMove(t, move(t, 0, { ...order, indices: [0], double: true }), "a")).toBe(false);
    t = play(t, 0, { ...order, indices: [0] });
    expect(t.seats[0].pot.map((p) => p.pos)).toEqual([1, 5, 7]);
  });

  it("T15　保留注文は本人以外に伏せ、未使用分を持ち越す。バーストは継続", () => {
    let s = round(24, 2, (t) => {
      t.board.settings.books.赤 = 2;
      t.seats[0].red = ["赤1", "赤4"];
      t.seats[0].drop = 8;
      t.seats[1].red = ["赤2"];
    });
    s = pull(s, 0, "白3", "白2", "白2", "白1");
    s = play(pull(s, 1, "白1"), 1, "stop");
    const reds = (indices: number[]) => ({ type: "reds" as const, indices, double: false });
    expect(game.validateMove(s, move(s, 0, reds([0, 0])), "a")).toBe(false);
    expect(redPlan({ ...s.seats[0], origin: 51, pot: [] }, reds([1, 0]))).toBeNull();
    const t = play(s, 0, reds([1]));
    expect(view(t, 1)).toEqual(view(play(s, 0, reds([])), 1));
    expect(view(t, 0).submitted).toEqual(reds([1]));
    s = play(t, 1, reds([]));
    expect(end(s.seats[0])).toBe(20);
    expect(s.seats[0]).toMatchObject({ stopped: "バースト", red: ["赤1"] });
    expect(s.queue).toEqual([{ seat: 1, kind: "roll" }]);
    s = play(play(s, 1, "roll"), 0, "D");
    expect(s.board.round).toBe(2);
    expect(s.seats[0].red).toEqual(["赤1"]);
    expect(s.hidden[0].bag).toContain("赤4");
    expect(s.hidden[0].bag).not.toContain("赤1");
  });

  it("T28・29　最後の白1で#52。白7ではビンか停止、8ではバーストを優先", () => {
    const s = round(24, 2, (t) => {
      t.seats[0].drop = 51;
      t.hidden[0].bag = ["白1"];
    });
    s.seats[0].white = 6;
    const t = pull(s, 0, "白1");
    expect(options(t)).toEqual(["keep", "bottle"]);
    const back = play(t, 0, "bottle");
    expect(back.seats[0]).toMatchObject({ white: 6, bagSize: 1, bottle: false, stopped: null });
    expect(end(back.seats[0])).toBe(51);
    expect(options(back)).toContain("draw");
    expect(play(t, 0, "keep").seats[0]).toMatchObject({ stopped: "満杯", bottle: true });
    s.seats[0].white = 7;
    const u = pull(s, 0, "白1");
    expect(u.seats[0]).toMatchObject({ stopped: "バースト", white: 8, bottle: true });
    expect(result(u.seats[0])).toMatchObject({ pos: 53, vp: 15, coins: 35 });
    const v = play(play(pull(u, 1, "白1"), 1, "stop"), 1, "roll");
    expect(options(v)).toEqual(["D", "E"]);
  });

  it("T30　上限で同一位置になる赤の候補は倍率なしの1件にまとめる", () => {
    const s = round(24, 2, (t) => {
      t.board.settings.books.黄 = 2;
      t.hidden[0].bag.push("黄1", "赤2", "橙1", "橙1");
      t.seats[0].drop = 46;
    });
    const t = pull(s, 0, "橙1", "橙1", "橙1", "黄1", "赤2");
    expect(t.seats[0].pot.at(-1)).toEqual({ chip: "赤2", steps: 2, pos: 52, bonus: "" });
    expect(t.seats[0]).toMatchObject({ stopped: "満杯", double: false });
  });
});
