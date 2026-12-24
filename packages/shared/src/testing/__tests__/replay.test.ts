import { describe, expect, it } from "vitest";
import { getAllGames, getGameDefinition } from "../../games/index.js";
import { fixedRuntime, replayGame } from "../replay.js";

describe("検証用の局面再生", () => {
  it.each(getAllGames())("$id は再生間で乱数列に干渉しない", (def) => {
    const playerIds = Array.from({ length: def.minPlayers }, (_, i) => String(i + 1));
    const replay = { seed: 1234, playerIds, steps: [] };
    const initial = replayGame(def, replay);
    replayGame(def, { ...replay, seed: 5678 });
    expect(replayGame(def, replay)).toEqual(initial);
  });

  it("開発用の時刻と乱数は再生ごとに同じ位置から始まる", () => {
    const first = fixedRuntime(1);
    const second = fixedRuntime(1);
    expect([first.now(), first.random(), first.now()]).toEqual([second.now(), second.random(), second.now()]);
    expect(first.random()).not.toBe(fixedRuntime(2).random());
  });

  it("知らない席と不正な手を手順番号付きで検出する", () => {
    const def = getGameDefinition("bluffit");
    const replay = { seed: 1, playerIds: ["a", "b"] };
    const step = { playerId: "a", move: { type: "bid", round: 1, value: 5 } } as const;
    expect(() => replayGame(def, { ...replay, steps: [step, step] })).toThrow("2 手目");
    expect(() => replayGame(def, { ...replay, steps: [{ ...step, playerId: "x" }] })).toThrow("1 手目");
    expect(() => replayGame(def, { ...replay, playerIds: ["a", "a"], steps: [] })).toThrow("参加者");
  });
});
