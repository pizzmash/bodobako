import { getAllGames } from "../../packages/shared/src/games/index.js";
import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, isMobile: true, contextOptions: { reducedMotion: "reduce" } });

test("プレイヤーカードのアバターから参加者情報を開き、回転後も同じ一覧から対戦に戻れる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/__dev/games/aiuebattle/battle?board=1");
  const players = page.getByRole("button", { name: "プレイヤー", exact: true });
  await players.tap();
  const profile = page.getByRole("button", { name: /とても長い.*の情報を表示/ });
  await expect(profile).toBeVisible();
  await expect(profile).not.toContainText("とても長い");
  const bounds = await profile.boundingBox();
  expect(bounds?.height).toBeGreaterThanOrEqual(44);
  expect(bounds?.width).toBe(bounds?.height);
  await profile.tap();
  const details = page.getByRole("dialog", { name: "参加者情報" });
  await expect(details).toContainText("とても長い参加者名のプレイヤーです二十字");
  await expect(details).toBeFocused();
  await expect(details).toBeInViewport({ ratio: .99 });
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await expect(profile).toBeFocused();
  await expect(profile).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(players).toHaveAttribute("aria-pressed", "true");
  await expect(profile).toBeVisible();
  await expect(profile).toBeInViewport({ ratio: .99 });
  await profile.tap();
  await expect(details).toBeInViewport({ ratio: .99 });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "ゲーム", exact: true }).tap();
  await expect(page.getByRole("region", { name: "みんなの回答" })).toBeVisible();
});

// 名前が長い2番目の席を使い、ヘッダー・ゲーム・参加者欄の幅を同時に確認する。
for (const { id, name } of getAllGames()) {
  test(`${name}の多人数卓で縦横の切り替えとプレイヤー欄の往復ができる`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/__dev/games/${id}/full?board=1&viewer=b`);
    const board = page.locator(`[data-game-board="${id}"]`);
    const gameTab = page.getByRole("button", { name: "ゲーム", exact: true });
    const playersTab = page.getByRole("button", { name: "プレイヤー", exact: true });
    await expect(board.locator(":scope > :visible").first()).toBeVisible();
    for (const [width, height, tabs] of [
      [320, 568, true], [639, 844, true], [640, 844, false], [667, 375, true],
    ] as const) {
      await test.step(`${width} × ${height}`, async () => {
        await page.setViewportSize({ width, height });
        await expect(playersTab).toHaveCount(tabs ? 1 : 0);
        await expect(board).toBeVisible();
        await expect.poll(() => board.evaluate(el => {
          const root = document.documentElement;
          return Math.max(root.scrollWidth - root.clientWidth, el.scrollWidth - el.clientWidth);
        })).toBe(0);
      });
    }
    await playersTab.tap();
    await expect(page.getByText("ゲームログ", { exact: true })).toBeVisible();
    await expect(board).toBeHidden();
    await gameTab.tap();
    await expect(board).toBeVisible();
    expect(errors).toEqual([]);
  });
}
