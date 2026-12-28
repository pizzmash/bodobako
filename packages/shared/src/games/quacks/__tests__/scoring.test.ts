import { describe, expect, it } from "vitest";
import { quacksDefinition as game } from "../definition.js";
import { moveError } from "../moves.js";
import { end, result, tubePreview, type Chip, type Placement } from "../public.js";
import { move, options, play, round, view, stopped, passBuy } from "./helpers.js";

function place(chip: Chip, pos: number): Placement {
  return { chip, pos, steps: 1, bonus: "" };
}

describe("B 黒・緑・紫", () => {
  it.each([
    {
      black: [0, 0],
      bonus: [
        [0, 0],
        [0, 0],
      ],
    },
    {
      black: [1, 1],
      bonus: [
        [1, 0],
        [1, 0],
      ],
    },
    {
      black: [2, 1],
      bonus: [
        [1, 1],
        [0, 0],
      ],
    },
    {
      black: [1, 0, 3, 1],
      bonus: [
        [1, 0],
        [0, 0],
        [1, 1],
        [0, 0],
      ],
    },
  ])("T16・17　黒 $black の左右比較と2人用効果", ({ black, bonus }) => {
    let s = stopped(
      (t) =>
        t.seats.forEach((p, i) => {
          p.pot = Array.from({ length: black[i] }, (_, j) => place("黒1", j + 1));
          p.stopped = "バースト";
        }),
      black.length,
    );
    for (const [i, [steps]] of bonus.entries())
      if (steps) {
        expect(view(s, i).prompt?.kind).toBe("black");
        s = play(play(s, i, "use"), i, "pot");
      }
    expect(s.board.phase).toBe("rights");
    expect(s.seats.map((p) => [p.drop, p.rubies - 1])).toEqual(bonus);
  });

  it.each([true, false])("T18　間隔によらず外側2枚だけを処理（赤追加 %s）", (red) => {
    let s = stopped((t) => {
      t.seats[0].pot = [place("緑1", 10), place("緑4", 14)];
      if (red) t.seats[0].pot.push(place("赤2", 16));
    });
    s = play(s, 0, "roll");
    expect(view(s).prompt?.note).toContain("#14 の緑4");
    s = play(s, 0, "use");
    if (!red) s = play(s, 0, "use");
    expect(s.seats[0].rubies).toBe(red ? 2 : 3);
  });

  it("T19　緑の本2は外から1枚ずつ。2回目の黄だけが解禁", () => {
    let s = stopped(
      (t) => {
        t.board.settings.books.緑 = 2;
        t.seats[0].pot = [place("緑2", 2), place("緑4", 6)];
      },
      2,
      24,
      2,
    );
    s = play(s, 1, "roll");
    expect(options(s)).toEqual(["黄1", "pass"]);
    s = play(s, 0, "黄1");
    expect(options(s)).toEqual(["青1", "赤1", "pass"]);
    s = play(s, 0, "青1");
    expect(s.hidden[0].bag.slice(-2)).toEqual(["黄1", "青1"]);
  });

  it.each([7, 8])("T20　白合計%i、緑の本3で動くのは7だけ。ダイス位置は変わらない", (white) => {
    let s = stopped((t) => {
      t.board.settings.books.緑 = 3;
      Object.assign(t.seats[0], { white, limit: 8, pot: [place("緑4", 4), place("緑2", 6), place("白3", 13)] });
      t.seats[1].origin = 15;
    });
    expect(s.queue).toEqual([{ kind: "roll", seat: 1 }]);
    s = play(s, 1, "roll");
    if (white === 7) {
      s = play(s, 0, "use");
      expect(result(s.seats[0])).toMatchObject({ pos: 20, coins: 17, vp: 4, ruby: true });
      expect(s.seats[0].rubies).toBe(2);
    } else {
      expect(view(s).prompt?.kind).toBe("buy");
      expect(end(s.seats[0])).toBe(13);
    }
    expect(s.seats[0].dicePos).toBe(14);
  });

  it("T21　緑の本4の支払いには黒の報酬を使える。後の印のルビーは使えない", () => {
    let s = stopped((t) => {
      t.board.settings.books.緑 = 4;
      t.seats[0].pot = [place("黒1", 1), place("緑1", 4), place("緑4", 8)];
      t.seats[0].rubies = 0;
    });
    s = play(s, 1, "roll");
    s = play(play(s, 0, "use"), 0, "pot");
    expect(s.seats[0].rubies).toBe(1);
    s = play(s, 0, "use");
    expect(s.board.phase).toBe("buy");
    expect(s.seats[0]).toMatchObject({ rubies: 1, drop: 2 });
  });

  it("T22　紫3枚のうち2枚の段階だけ使い、3枚とも回収", () => {
    let s = stopped((t) => {
      t.seats[0].pot = [1, 2, 3].map((i) => place("紫1", i));
    });
    s = play(play(s, 1, "roll"), 0, "2");
    expect(s.seats[0]).toMatchObject({ score: 1, rubies: 2, drop: 0 });
    s = play(play(s, 0, passBuy), 1, passBuy);
    expect(s.hidden[0].bag.filter((c) => c === "紫1")).toHaveLength(3);
  });

  it("T23　紫4枚の外側2枚を返納、残り2枚だけ回収。選べる段階は1つ", () => {
    let s = stopped((t) => {
      t.board.settings.books.紫 = 2;
      t.board.stock.紫1 -= 4;
      t.seats[0].pot = [2, 3, 4, 5].map((i) => place("紫1", i));
    });
    s = play(play(play(s, 1, "roll"), 0, "2"), 0, "pot");
    expect(s.seats[0].pot.map((t) => !!t.returned)).toEqual([false, false, true, true]);
    expect(s.seats[0]).toMatchObject({ score: 4, d: 1, drop: 1 });
    expect(s.board.stock.紫1).toBe(13);
    expect(s.hidden[0].bag.slice(-2)).toEqual(["緑1", "青2"]);
    s = play(play(s, 0, passBuy), 1, passBuy);
    expect(s.hidden[0].bag.filter((c) => c === "紫1")).toHaveLength(2);
  });

  it("T24　紫の本3で読むのは乗ったマスの評価点", () => {
    let s = stopped((t) => {
      t.board.settings.books.紫 = 3;
      t.seats[0].pot = [9, 10, 26, 45].map((i) => place("紫1", i));
    });
    s = play(play(s, 0, "roll"), 0, "use");
    expect(s.seats[0].score - s.seats[0].d).toBe(7);
  });

  it("T25　紫2枚で緑1を昇格、飛び級不可。判定と印刷値は変更しない", () => {
    let s = stopped((t) => {
      t.board.settings.books.紫 = 4;
      t.seats[0].pot = [place("緑1", 1), place("紫1", 2), place("紫1", 3)];
    });
    s = play(s, 1, "roll");
    expect(options(s)).toEqual(["0-1", "pass"]);
    s = play(s, 0, "0-1");
    expect(s.seats[0].pot[0]).toMatchObject({ chip: "緑1", pos: 1, returned: true });
    expect(end(s.seats[0])).toBe(3);
    expect(s.hidden[0].bag.at(-1)).toBe("緑2");
  });
});
describe("購入、在庫、雫", () => {
  it("最遠が同じなら開始席順。買い物前と購入なしの確定を区別する", () => {
    const s = stopped((t) => {
      t.board.first = 1;
      t.seats[0].origin = 13;
    });
    expect(view(s, 1).prompt?.note).toContain("B席 → A席");
    const t = play(play(s, 1, "roll"), 0, "roll");
    expect(t.seats.map((p) => p.shoppingDone)).toEqual([false, false]);
    const u = play(t, 1, passBuy);
    expect(u.seats.map((p) => p.shoppingDone)).toEqual([false, true]);
    expect(play(u, 0, passBuy).board.history[0].seats.every((p) => p.shoppingDone)).toBe(true);
  });

  it("T26　ルビー5個から2歩の着地報酬を逐次使い、薬ビンを補充する", () => {
    let s = stopped(
      (t) => {
        t.board.settings.tubes = true;
        Object.assign(t.seats[0], { bottle: false, rubies: 5 });
      },
      2,
      11,
    );
    s = play(play(s, 1, "roll"), 1, passBuy);
    for (const [key, rubies] of [
      ["tube", 4],
      ["tube", 2],
      ["refill", 0],
    ] as const) {
      s = play(s, 0, key);
      expect(s.seats[0].rubies).toBe(rubies);
    }
    expect(s.board.round).toBe(4);
    expect(s.seats[0]).toMatchObject({ tube: 2, score: 1, bottle: true });
  });

  it("T27　予算14で同色と超過を拒否、成立時だけ2枚まとめて引き当てる", () => {
    const s = play(
      stopped((t) => {
        t.seats[0].origin = 13;
        t.seats[1].origin = 10;
      }),
      0,
      "roll",
    );
    const stock = { ...s.board.stock };
    for (const items of [["緑1", "緑2"], ["赤1", "青2"], ["白1"]] satisfies Chip[][]) {
      expect(game.validateMove(s, move(s, 0, { type: "buy", items }), "a")).toBe(false);
    }
    expect(s.board.stock).toEqual(stock);
    const t = play(s, 0, { type: "buy", items: ["赤1", "緑2"] });
    expect(t.board.stock.赤1).toBe(stock.赤1 - 1);
    expect(t.board.stock.緑2).toBe(stock.緑2 - 1);
    expect(t.seats[0].order).toEqual(["赤1", "緑2"]);
    expect(t.hidden[0].bag).not.toContain("赤1");
    expect(play(t, 1, passBuy).hidden[0].bag).toContain("赤1");
  });

  it("T35　2歩を試験管12と鍋の終点に分け、報酬を取り直さない", () => {
    const s = round(1, 2, (t) => {
      t.board.settings.tubes = true;
      Object.assign(t.seats[0], { tube: 11, drop: 51 });
    });
    const t = play(s, 0, "tube");
    expect(t.seats[0]).toMatchObject({ tube: 12, drop: 52, score: 4 });
    expect(view(t).ticket).toBeNull();
    expect(t.hidden[0].bag).not.toContain("黄4");
    expect(tubePreview(t.board, t.seats[0])).toBe("完了");
    expect(play(s, 0, "pot").seats[0]).toMatchObject({ tube: 12, drop: 52, score: 4 });
  });

  it("T36　移動先がなければ緑の本4でルビーを払えない", () => {
    let s = stopped((t) => {
      t.board.settings.books.緑 = 4;
      t.board.settings.tubes = true;
      Object.assign(t.seats[0], { drop: 52, tube: 12, rubies: 3, pot: [place("緑1", 51), place("緑1", 52)] });
    });
    s = play(s, 0, "roll");
    expect(s.board.phase).toBe("buy");
    expect(s.seats[0].rubies).toBe(3);
  });

  it("T40　最後の青2が売り切れたら後の注文は全体を拒否し、注文をやり直せる", () => {
    let s = stopped((t) => {
      t.board.stock.青2 = 1;
      t.seats[0].origin = 14;
    });
    s = play(play(s, 0, "roll"), 0, { type: "buy", items: ["青2"] });
    const stale = move(s, 1, { type: "buy", items: ["緑1", "青2"] });
    expect(game.validateMove(s, stale, "b")).toBe(false);
    expect(moveError(s, stale, "b")).toBe("注文を確認してください（青2・売切）");
    expect(s.seats[1].order).toEqual([]);
    expect(s.board.stock.緑1).toBe(13);
    expect(view(s, 1).prompt?.kind).toBe("buy");
    s = play(s, 1, { type: "buy", items: ["緑1", "赤2"] });
    expect(s.board.stock).toMatchObject({ 緑1: 12, 青2: 0, 赤2: 7 });
  });
});
