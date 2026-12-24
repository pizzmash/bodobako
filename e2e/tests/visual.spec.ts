import { expect, test, type Page } from "@playwright/test";
import { stabilizeFonts } from "../fixtures/visual";

test.use({ contextOptions: { reducedMotion: "reduce" }, locale: "ja-JP", timezoneId: "Asia/Tokyo", deviceScaleFactor: 1 });

const sizes = [
  [1440, 900], [768, 1024], [844, 390], [640, 844], [639, 844], [390, 844], [320, 568],
] as const;

async function inspect(page: Page, scene: string) {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`/__dev/games/${scene}?board=1`);
  const duel = scene === "bluffit/duel";
  const coyote = scene === "coyote/full";
  const action = page.getByRole("button", { name: duel ? "相手の伏せ札をめくる" : coyote ? "遊び方" : /ギブアップ/ });
  await expect(action).toBeVisible({ timeout: 10_000 });
  await stabilizeFonts(page);
  for (const [width, height] of sizes) {
    await test.step(`${width} × ${height}`, async () => {
      await page.setViewportSize({ width, height });
      // モーダル中は背景が inert になるため DOM 上のタブを確認する。
      await expect(page.locator("button").filter({ hasText: /^プレイヤー$/ })).toHaveCount(width < 640 ? 1 : 0);
      await expect(action).toBeEnabled();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      if (duel) {
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeInViewport({ ratio: 0.99 });
      }
      if (coyote) {
        await expect(page.locator(".cy-seat")).toHaveCount(9);
        await expect(page.getByRole("main")).toBeInViewport({ ratio: 0.99 });
      }
      if (width === 1440 || width === 390) {
        await expect(page).toHaveScreenshot(`${scene.replace("/", "-")}-${width}.png`, {
          animations: "disabled", maxDiffPixelRatio: 0.002,
        });
      }
    });
  }
  // 最小幅でも必要な操作まで到達できる。タブはモーダルを閉じてから確認する。
  await action.click();
  if (duel) {
    await page.getByRole("button", { name: "テーブルへ" }).click();
  } else if (coyote) {
    await expect(page.getByText("月夜の駆け引き · 遊び方")).toBeVisible();
    await page.keyboard.press("Escape");
  } else {
    await expect(page.getByText("かえで の番")).toBeVisible();
  }
  await page.getByRole("button", { name: "プレイヤー", exact: true }).click();
  await expect(page.getByText("ゲームログ", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "ゲーム", exact: true }).click();
  await expect(page.getByText("ゲームログ", { exact: true })).not.toBeVisible();
  expect(errors).toEqual([]);
}

for (const scene of ["bluffit/duel", "coyote/full", "hyper-robot/solving"]) {
  test(`表示と操作の回帰検証 ${scene}`, async ({ page }) => inspect(page, scene));
}
