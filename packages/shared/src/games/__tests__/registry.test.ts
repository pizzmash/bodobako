import { describe, expect, expectTypeOf, it } from "vitest";
import { fixedRuntime } from "../../testing/replay.js";
import { getAllGames, getGameDefinition, isGameId, type GamePlayerView, type GameState } from "../index.js";

const games = getAllGames();

describe("ゲーム登録と通信の共通契約", () => {
  it("登録キーと ID が一致し、未登録のプロパティを参照できない", () => {
    expect(new Set(games.map(g => g.id)).size).toBe(games.length);
    for (const game of games) {
      expect(game.id).toMatch(/^[a-z0-9-]+$/);
      expect(getGameDefinition(game.id)).toBe(game);
      expect(isGameId(game.id)).toBe(true);
      expect(game.name.trim()).not.toBe("");
      expect(game.description.trim()).not.toBe("");
    }
    for (const key of ["", "constructor", "__proto__", "toString", "not-a-game"]) {
      expect(isGameId(key)).toBe(false);
      expect(getGameDefinition(key)).toBeUndefined();
    }
  });

  it.each(games)("$id の人数範囲、入力解析、保存・復帰と本人向け JSON", def => {
    expect(Number.isInteger(def.minPlayers)).toBe(true);
    expect(def.minPlayers).toBeGreaterThan(0);
    if (def.maxPlayers !== null) {
      expect(Number.isInteger(def.maxPlayers)).toBe(true);
      expect(def.maxPlayers).toBeGreaterThanOrEqual(def.minPlayers);
    }
    if (def.cpu) {
      expect(Number.isSafeInteger(def.cpu.maxSeats)).toBe(true);
      expect(def.cpu.maxSeats).toBeGreaterThan(0);
      if (def.cpu.maxMovesPerGame !== undefined) {
        expect(Number.isSafeInteger(def.cpu.maxMovesPerGame)).toBe(true);
        expect(def.cpu.maxMovesPerGame).toBeGreaterThan(0);
      }
    }
    for (const invalid of [null, false, 1, "", [], {}, { type: "__unknown__" }]) {
      expect(def.parseMove(invalid)).toBeNull();
    }
    for (const count of new Set([def.minPlayers, def.maxPlayers ?? def.minPlayers + 2])) {
      const players = Array.from({ length: count }, (_, i) => `seat-${i}`);
      const initial = def.createInitialState([...players], players.at(-1), fixedRuntime(42));
      const restored = structuredClone(initial);
      expect(def.getStatus(restored)).toBe("playing");
      const turn = def.getCurrentPlayerId(restored);
      expect(["", ...players]).toContain(turn);
      for (const player of players) {
        const view = def.getPlayerView(restored, player);
        const received = JSON.parse(JSON.stringify(view));
        expect(received).toEqual(view);
        expect(received).toEqual(def.getPlayerView(initial, player));
        expect(def.getCurrentPlayerId(received)).toBe(turn);
        expect(def.getLogEntries?.(received, structuredClone(received)) ?? []).toEqual([]);
      }
      expect(restored).toEqual(initial);
    }
  });

  it("状態型と各席の表示型を別々に推論する", () => {
    expectTypeOf<GameState<"coyote">>().toHaveProperty("deck");
    expectTypeOf<GamePlayerView<"coyote">>().not.toHaveProperty("deck");
  });
});
