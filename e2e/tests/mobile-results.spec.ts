import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

for (const scene of [
  { game: "nana", name: "ナナ", moves: ["確認してセット獲得"], summary: "みんなの獲得セット", count: 5, score: "7" },
  { game: "ciao-ciao", name: "チャオチャオ", moves: ["信じる"], summary: "最終得点", count: 4, score: "6" },
  { game: "hyper-robot", name: "ハイパーロボット", moves: ["赤ロボットを選択", "下に移動 D14", "右に移動 F14"], summary: "獲得チップ", count: 10, score: "1枚" },
]) {
  test(`${scene.name}は終局後もゲームタブに全員の成績と再戦操作を表示する`, async ({ page }) => {
    await page.goto(`/__dev/games/${scene.game}/finish?board=1`);
    const board = page.locator("[data-game-board]");
    for (const name of scene.moves) {
      await board.getByRole("button", { name, exact: true }).tap();
    }
    const summary = board.getByRole("region", { name: scene.summary });
    const restart = board.getByRole("button", { name: /再戦/ });
    await expect(restart).toBeVisible();
    await expect(summary.getByRole(scene.game === "ciao-ciao" ? "rowheader" : "listitem")).toHaveCount(scene.count);
    await expect(summary).toContainText("とても長い参加者名");
    await expect(summary.getByText(scene.score, { exact: true })).toBeVisible();
    if (scene.game === "ciao-ciao") {
      await expect(summary.getByRole("img", { name: "ゴール 3個" })).toBeVisible();
    }
    for (const [width, height] of [[320, 568], [520, 320], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await expect(summary).toBeInViewport({ ratio: .99 });
      await expect(restart).toBeInViewport({ ratio: .99 });
      await expect(board.getByRole("button", { name: "ロビーに戻る" })).toBeInViewport({ ratio: .99 });
    }
    await expect(page.getByRole("button", { name: "ゲーム", exact: true })).toHaveAttribute("aria-pressed", "true");
  });
}
