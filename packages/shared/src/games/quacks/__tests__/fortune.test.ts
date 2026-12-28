import { describe, expect, it } from "vitest";
import { quacksDefinition as game } from "../definition.js";
import { end, result, type Chip } from "../public.js";
import type { State } from "../types.js";
import { move, options, passBuy, play, pull, round, stopped, view } from "./helpers.js";

const tubes = (s: State) => {
  s.board.settings.tubes = true;
};

describe("紫地の幸運カード", () => {
  it("F01・F02　未解禁の紫を得ず、試験管の1歩ずつの報酬を処理", () => {
    const s = round(1, 2, tubes);
    expect(options(s)).toEqual(["pot", "tube"]);
    expect(play(play(s, 0, "tube"), 0, "tube").seats[0]).toMatchObject({ tube: 2, score: 1, rubies: 2 });
    const t = play(round(2, 2, tubes), 0, "tube");
    expect(t.seats[0]).toMatchObject({ tube: 1, score: 0, rubies: 2, active: false });
    expect(options(round(1, 2, tubes, 3))).toContain("紫1");
    const u = round(2, 2, (s) => {
      tubes(s);
      s.seats[0].tube = 8;
    });
    expect(view(u).prompt?.options[1].detail).toContain("未解禁");
    expect(play(u, 0, "tube").seats[0].tube).toBe(9);
  });

  it("F03・F10　授受の前に最少の全員を固定", () => {
    const setup = (s: State) =>
      s.seats.forEach((p, i) => {
        p.score = p.rubies = i ? 1 : 2;
      });
    expect(round(3, 3, setup).seats.map((p) => p.rubies)).toEqual([2, 2, 2]);
    expect(round(10, 3, setup).seats.map((p) => p.bagSize)).toEqual([9, 10, 10]);
    expect(round(10, 3).seats.map((p) => p.bagSize)).toEqual([10, 10, 10]);
  });

  it("F04　比較は白を含む全5枚。借り出した現物を戻し、最少同点2人に青2、ほかにルビー", () => {
    const bags: Chip[][] = [
      ["白3", "橙1", "緑1", "白1", "白1"],
      ["白1", "白1", "白1", "赤2", "青2"],
      ["緑4", "黒1", "赤1", "青1", "橙1"],
    ];
    let s = round(4, 3, (t) =>
      t.hidden.forEach((h, i) => {
        h.bag = [...bags[i]];
      }),
    );
    expect(view(s).candidates).toEqual(bags[0]);
    expect(s.seats.map((p) => p.checking)).toEqual([5, 5, 5]);
    const other = structuredClone(s);
    other.hidden[1].candidates = [...bags[2]];
    expect(view(other)).toEqual(view(s));
    s = play(play(s, 1, "ready"), 2, "ready");
    expect(s.board.events.some((e) => e[3].includes("合計"))).toBe(false);
    s = play(s, 0, "ready");
    expect(s.hidden.map((h) => h.bag)).toEqual([[...bags[0], "青2"], [...bags[1], "青2"], bags[2]]);
    expect(s.seats.map((p) => p.rubies)).toEqual([1, 1, 2]);
    expect(s.board.stock.青2).toBe(8);
  });

  it("F05・F06　報酬と交換で選べる色・値を分け、成立した分だけ払う", () => {
    const s = round(5);
    expect(options(s)).toEqual(["黒1", "緑2", "青2", "赤2", "rubies"]);
    expect(play(s, 0, "黒1").hidden[0].bag).toContain("黒1");
    const t = round(6);
    expect(options(t)).toEqual(["橙1", "緑1", "青1", "赤1", "pass"]);
    expect(game.validateMove(t, move(t, 0, "黒1"), "a")).toBe(false);
    const u = play(play(t, 0, "橙1"), 1, "pass");
    expect(u.seats.map((p) => [p.bagSize, p.rubies])).toEqual([
      [10, 0],
      [9, 1],
    ]);
    expect(u.board.rubies).toBe(19);
  });

  it("F07・F12　交換・倍化するのはしっぽだけ", () => {
    const setup = (s: State) => {
      s.seats[0].drop = 2;
      s.seats[0].score = 12;
      s.seats[1].score = 20;
    };
    expect(play(round(7, 2, setup, 2), 0, "3").seats[0]).toMatchObject({ rubies: 4, tails: 1, origin: 3 });
    expect(round(12, 2, setup, 2).seats[0]).toMatchObject({ rubies: 1, tails: 8, origin: 10 });
    expect(round(12, 2, setup, 1).seats[0].origin).toBe(2);
  });

  it("F08　カボチャは袋へ。開始時の出目でAの回数を消費しない", () => {
    const s = play(round(8), 0, "roll", () => 0.75);
    expect(s.board.stock.橙1).toBe(17);
    expect(s.seats[0]).toMatchObject({ bagSize: 10, fortuneRoll: "橙1", rolls: [] });
    const t = play(s, 1, "roll");
    expect(t.seats[1]).toMatchObject({ score: 1, fortuneRoll: "1点", rolls: [] });
    expect(t.board.phase).toBe("brew");
  });

  it("F09　昇格不能なら緑。昇格可能で辞退したときは得ない。選んだ現物だけを交換", () => {
    const s = round(9, 2, (t) => {
      t.hidden[0].bag = ["白3", "白1", "白1", "橙1"];
      t.hidden[1].bag = ["緑1", "緑2", "緑4", "橙1"];
    });
    expect(s.hidden[0].bag.at(-1)).toBe("緑1");
    expect(view(s, 0).candidates).toEqual([]);
    expect(options(s, 1)).toEqual(["0", "1", "pass"]);
    expect(play(s, 1, "pass").hidden[1].bag).toEqual(["緑1", "緑2", "緑4", "橙1"]);
    const t = play(s, 1, "1");
    expect(t.hidden[1].bag).toEqual(["緑1", "緑4", "橙1", "緑4"]);
    expect(t.board.stock).toMatchObject({ 緑2: 11, 緑4: 12 });
  });

  it("F13　除外とは別に第6回用の白1を必ず追加。除外や加点は起点決定より先", () => {
    let s = play(play(round(13, 2, undefined, 5), 0, "remove"), 1, "points");
    expect(s.seats.map((p) => [p.score, p.bagSize, p.tails])).toEqual([
      [0, 8, 1],
      [4, 9, 0],
    ]);
    s = play(pull(s, 0, "白1"), 0, "stop");
    s = play(pull(s, 1, "白1"), 1, "stop");
    s = play(play(s, 0, "roll"), 0, passBuy);
    expect(s.board.round).toBe(6);
    expect(s.hidden.map((h) => h.bag.filter((c) => c === "白1").length)).toEqual([4, 5]);
  });

  it("F14　公開前の2本を2点に替えた後で1本に数え直す", () => {
    let s = round(
      14,
      2,
      (t) => {
        t.seats[0].score = 16;
        t.seats[1].score = 20;
      },
      2,
    );
    s = play(play(s, 0, "points"), 1, "緑4");
    expect(s.seats[0]).toMatchObject({ score: 18, tails: 1, bagSize: 9 });
    expect(s.seats[1]).toMatchObject({ score: 20, tails: 0, bagSize: 10 });
  });
});
describe("青地の幸運カード", () => {
  it("F15・F24　白7の雫、無料補充は通常支払い・最終換算より先", () => {
    let s = stopped(
      (t) => {
        tubes(t);
        t.seats[0].white = 7;
      },
      2,
      15,
      9,
    );
    s = play(s, 1, "roll");
    expect(options(s)).toEqual(["pot", "tube"]);
    s = play(s, 0, "tube");
    expect(s.seats[0]).toMatchObject({ tube: 1, f: 1, rubies: 0 });
    expect(s.board.phase).toBe("finished");
    const t = stopped((t) => {
      Object.assign(t.seats[0], { bottle: false, rubies: 2 });
    });
    const u = play(play(t, 1, "roll"), 1, passBuy);
    expect(u.seats[0]).toMatchObject({ bottle: true, rubies: 2 });
    expect(options(u)).toEqual(["pot", "end"]);
  });

  it.each([0, 1])("F16　バースト・E選択・共通ルビー%i個。印があれば2点", (stock) => {
    const s = stopped(
      (t) => {
        t.board.rubies = stock;
        Object.assign(t.seats[0], { stopped: "バースト", origin: 8 });
      },
      2,
      16,
    );
    const t = play(play(s, 1, "roll"), 0, "E");
    expect(t.seats[0]).toMatchObject({ score: 2, rubies: 1 + stock, markRubies: stock, d: 0 });
  });

  it("F17　2個を受け取るときは在庫まで。先の席から1個ずつ配らない", () => {
    const s = stopped(
      (t) => {
        t.board.rubies = 1;
        t.seats.forEach((p) => {
          p.origin = 8;
        });
      },
      2,
      17,
    );
    const t = play(play(s, 0, "roll"), 1, "roll");
    expect(t.seats.map((p) => p.rubies)).toEqual([2, 1]);
    expect(t.seats.map((p) => p.markRubies)).toEqual([1, 0]);
    expect(t.board.rubies).toBe(0);
  });

  it("T34・F18　開始席からバーストの左隣に配り、1枚だけの赤2は先着のBのみ", () => {
    const start = (all: boolean) =>
      stopped(
        (t) => {
          t.board.stock.赤2 = 1;
          t.seats[0].protected = true;
          t.seats.forEach((p, i) => {
            if (all || i !== 1) p.stopped = "バースト";
          });
        },
        3,
        18,
      );
    let s = play(start(true), 1, "赤2");
    expect(options(s, 2)).toEqual(["緑2", "青2", "黄2"]);
    expect(game.validateMove(s, move(s, 2, "赤2"), "c")).toBe(false);
    s = play(play(s, 2, "緑2"), 0, "青2");
    expect(s.board.phase).toBe("rights");
    expect(s.hidden.map((h) => h.bag.at(-1))).toEqual(["青2", "赤2", "緑2"]);
    expect(s.seats.every((p) => !p.rolls.length)).toBe(true);
    const t = play(play(start(false), 1, "赤2"), 0, "青2");
    expect(t.hidden.map((h) => h.bag.length)).toEqual([10, 10, 9]);
    expect(t.queue).toEqual([{ kind: "roll", seat: 1 }]);
  });

  it("T31・F19　青で見ただけの白は除外。初めて置いた白だけ無料、ビンは満杯", () => {
    let s = round(19, 2, (t) => {
      t.hidden[0].bag = ["青2", "白1", "白2"];
    });
    s = play(play(pull(s, 0, "青2"), 0, "use"), 0, "pass");
    s = pull(s, 0, "白2");
    expect(options(s)).toEqual(["keep", "free", "bottle"]);
    s = play(s, 0, "free");
    expect(s.seats[0]).toMatchObject({ bottle: true, white: 0, bagSize: 2 });
    expect(options(pull(s, 0, "白2"))).toEqual(["draw", "bottle", "stop"]);
  });

  it("T41・F20　同着各2投。1投目の復元後は未確定の行き先と2投目だけ", () => {
    let s = stopped(
      (t) => {
        tubes(t);
        t.seats[0].origin = 13;
      },
      2,
      20,
    );
    const old = move(s, 0, "roll");
    s = play(s, 0, "roll", () => 0.99);
    const restored = JSON.parse(JSON.stringify(s));
    expect(view(restored)).toEqual(view(s));
    expect(s.seats[0].rolls).toEqual(["雫"]);
    expect(options(restored)).toEqual(["pot", "tube", "pass"]);
    expect(game.validateMove(restored, old, "a")).toBe(false);
    s = play(restored, 0, "tube");
    expect(game.validateMove(s, old, "a")).toBe(false);
    expect(view(s).prompt?.note).toContain("2 / 2");
    s = play(play(play(s, 0, "roll"), 1, "roll"), 1, "roll");
    expect(s.seats.map((p) => p.rolls)).toEqual([
      ["雫", "1点"],
      ["1点", "1点"],
    ]);
    expect(s.seats[0].tube).toBe(1);
  });

  it("F21　4枚目の超過に1度だけやり直し。他席や公開済みの結果を消さない", () => {
    const draw = (s: State) => pull(s, 0, "白3", "白2", "白2", "白1");
    let s = draw(pull(round(21), 1, "白2"));
    expect(options(s)).toEqual(["restart", "keep"]);
    const t = play(s, 0, "keep");
    expect(t.seats[0].stopped).toBe("バースト");
    s = play(s, 0, "restart");
    expect(s.seats[1].white).toBe(2);
    expect(s.board.events.some((e) => e[3].includes("やり直し"))).toBe(true);
    expect(draw(s).seats[0]).toMatchObject({ retry: "used", stopped: "バースト", white: 8 });
  });

  it.each([3, 4] as const)("F21　青の本%iの仮報酬と使用済みビン・今回保留した赤だけを巻き戻す", (edition) => {
    const start = round(21, 2, (t) => {
      t.board.settings.books.青 = edition;
      t.board.settings.books.赤 = 2;
      t.seats[0].red = ["赤1"];
      t.hidden[0].bag.push("青4", "赤2");
    });
    let s = play(pull(start, 0, "橙1", "青4"), 0, "use");
    expect(s.seats[0]).toMatchObject({
      provisionalPoints: edition === 4 ? 4 : 0,
      provisionalRubies: edition === 3 ? 1 : 0,
    });
    s = play(pull(s, 0, "白2"), 0, "bottle");
    s = pull(s, 0, "赤2", "白2", "白3");
    expect(s.seats[0]).toMatchObject({ landed: 5, bottle: false, red: ["赤1", "赤2"] });
    const kept = play(s, 0, "keep");
    expect(kept.seats[0]).toMatchObject({
      retry: "passed",
      provisionalPoints: 0,
      provisionalRubies: 0,
      rubies: edition === 3 ? 2 : 1,
      score: edition === 4 ? 4 : 0,
    });
    s = play(s, 0, "restart");
    expect(s.seats[0]).toMatchObject({ retry: "used", score: 0, rubies: 1, bottle: true, red: ["赤1"], pot: [] });
    expect(s.board.rubies).toBe(start.board.rubies);
    expect(s.hidden[0].bag).toEqual(start.hidden[0].bag);
  });
  it("T32　青の候補で5枚目の青を置いた場合、次の候補より先にF21を処理する", () => {
    const start = round(21, 2, (t) => {
      t.hidden[0].bag = ["白2", "橙1", "白1", "青2", "青1", "白3"];
    });
    let s = pull(start, 0, "白2", "橙1", "白1", "青2");
    s = play(play(s, 0, "use"), 0, "0");
    expect(view(s).prompt?.kind).toBe("retry");
    expect(s.hidden[0].bag).toEqual(["白3"]);
    expect(play(s, 0, "restart").hidden[0].bag).toEqual(start.hidden[0].bag);
    s = play(play(s, 0, "keep"), 0, "use");
    expect(view(s).candidates).toEqual(["白3"]);
    expect(view(play(s, 0, "pass")).prompt?.kind).toBe("draw");
  });

  it.each(["白2", "白3", "青2", "赤2"] as const)("T33・F22　安全な追加の%sは1枚のみ。未採用の候補は戻す", (chip) => {
    let s = stopped(
      (t) => {
        Object.assign(t.seats[0], { origin: 9, white: chip === "白3" ? 7 : 6 });
        t.board.settings.books.赤 = 2;
        t.hidden[0].bag = [chip, "緑1", "橙1"];
      },
      2,
      22,
    );
    s = play(s, 0, "3");
    expect(view(s).candidates).toHaveLength(3);
    expect(view(s, 1).candidates).toHaveLength(0);
    expect(options(s)).not.toContain("3");
    s = play(s, 0, "0");
    expect(end(s.seats[0])).toBe(chip === "白3" ? 12 : 11);
    expect(s.seats[0]).toMatchObject({ stopped: "ストップ", active: false, red: [], bottle: true });
    expect(s.hidden[0].bag).toEqual(["緑1", "橙1"]);
    expect(view(s, 1).prompt?.kind).toBe("extra");
    if (chip === "白2") {
      expect(s.seats[0]).toMatchObject({ white: 8, extraSafe: true });
      expect(result(s.seats[0])).toMatchObject({ pos: 12, vp: 2, coins: 12 });
    } else if (chip === "白3") expect(s.seats[0].white).toBe(10);
  });

  it("F23　祭りの＋1は黄による倍化の後", () => {
    const s = round(23, 2, (t) => {
      t.board.settings.books.黄 = 2;
      t.hidden[0].bag.push("黄1");
    });
    const t = pull(s, 0, "黄1", "橙1");
    expect(options(t)).toEqual(["3", "4"]);
    expect(play(t, 0, "4").seats[0].pot.at(-1)?.steps).toBe(3);
  });
});
