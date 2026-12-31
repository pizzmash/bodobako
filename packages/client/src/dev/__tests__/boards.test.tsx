import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getGameUI } from "../../games/registry";
import { LabBoard } from "../LabBoard";
import { scenes } from "../scenes";

describe("ゲーム UI の共通契約", () => {
  it("未登録の ID では画面を読み込まない", () => {
    expect(getGameUI("constructor")).toBeUndefined();
    expect(getGameUI("missing")).toBeUndefined();
  });

  it.each(scenes.filter(s => s.id === "initial"))("$gameId の盤面と参加者欄を読み込める", async scene => {
    const ui = getGameUI(scene.gameId);
    expect(ui?.Board).toBeDefined();
    expect(ui?.PlayerSlot).toBeDefined();
    const { container } = render(<LabBoard scene={scene} initialViewer={scene.viewer} />);
    await waitFor(() => {
      const board = container.querySelector(`[data-game-board="${scene.gameId}"]`);
      expect(board?.childElementCount ?? 0).toBeGreaterThan(0);
      expect(board?.classList.contains("bb")).toBe(ui?.supportsDarkMode === true);
    }, { timeout: 3000 });
    expect(screen.getByText("ゲームログ")).toBeDefined();
    expect(screen.queryByText("ゲームの読み込みに失敗しました")).toBeNull();
  });
});
