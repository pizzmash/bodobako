import { describe, expect, it } from "vitest";
import { getAllGames } from "@bodobako/shared";
import { playScene, scenes } from "../scenes";

describe("Game Lab", () => {
  it("全ゲームの開始画面がある", () => {
    expect(scenes.filter(s => s.id === "initial").map(s => s.gameId)).toEqual(getAllGames().map(g => g.id));
  });

  it.each(scenes)("$gameId/$id は全席で同じ局面を再生できる", (scene) => {
    for (const viewer of scene.playerIds) {
      expect(playScene(scene, viewer)).toEqual(playScene(scene, viewer));
    }
  });

  it("一騎打ちは第三者に当事者の指し値を見せず、挑戦者だけが公開できる", () => {
    const scene = scenes.find(s => s.id === "duel")!;
    const before = playScene(scene, "c").gameState.state;
    expect(before).toMatchObject({ bid: 2, pendingDuel: { attacker: "b", defender: "a" } });
    expect(before).not.toHaveProperty("bids");
    const move = { type: "reveal", round: 1 };
    expect(() => playScene(scene, "c", [{ playerId: "c", move }])).toThrow("6 手目");
    const after = playScene(scene, "c", [{ playerId: "b", move }]).gameState.state;
    expect(after).toMatchObject({ duels: [{ winner: "b" }], pendingDuel: null });
  });

  it("脱落した人の画面に山札を含めない", () => {
    const scene = scenes.find(s => s.id === "eliminated")!;
    const view = playScene(scene, "a").gameState.state;
    expect(view).toMatchObject({ eliminatedPlayerIds: ["a"], lives: { a: 0 }, phase: "bidding" });
    expect(view).not.toHaveProperty("deck");
  });

  it("固定盤面で解答者と宣言手数が決まっている", () => {
    const scene = scenes.find(s => s.id === "solving")!;
    expect(playScene(scene, "a").gameState.state).toMatchObject({
      phase: "solving", bids: [{ playerId: "a", count: 8 }, { playerId: "b", count: 10 }],
    });
  });
});
