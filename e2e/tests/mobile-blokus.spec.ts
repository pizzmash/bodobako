import { expect, test, type Page } from "@playwright/test";

test.use({
  hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 },
  contextOptions: { reducedMotion: "reduce" },
});

async function tapPoint(page: Page, xOffset = 0) {
  const point = await page.locator(".blk-candidate").first().boundingBox();
  if (!point) throw new Error("配置候補が表示されていません");
  await page.touchscreen.tap(point.x + point.width / 2 + xOffset, point.y + point.height / 2);
}

for (const game of ["blokus", "blokus-trigon"]) {
  const trigon = game === "blokus-trigon";
  const lastMove = trigon ? ".bkt-last-piece" : ".blk-cell-last-piece";

  test(`${game} タップで仮置き、拡大・向きの変更・選び直しを経てボタンで確定`, async ({ page }) => {
    await page.goto(`/__dev/games/${game}/initial?board=1`);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const red = page.getByRole("button", { name: /^赤のピース 残り/ });
    await red.tap();
    await expect(page.locator(".blk-palette-item:enabled")).toHaveCount(0);
    await page.getByRole("button", { name: /^青のピース 残り/ }).tap();
    await page.getByRole("button", { name: /^青のピース1・/ }).tap();

    const place = button("ここに置く");
    await expect(place).toBeDisabled();
    await tapPoint(page, 12);
    await expect(place).toBeEnabled();
    await expect(page.locator(lastMove)).toHaveCount(0);
    await button("盤面を拡大").tap();
    await expect(page.locator(".blk-target")).toBeInViewport();
    await button("盤面を全体表示").tap();
    if (trigon) {
      // 単三角の初手は下向きだけ。上向きのまま送信できない。
      await button("回転").tap();
      await expect(place).toBeDisabled();
      await button("置ける向きに変更").tap();
      await expect(place).toBeDisabled();
    }
    await button("ピースを選び直す").tap();
    await expect(place).toHaveCount(0);
    await expect(page.locator(lastMove)).toHaveCount(0);

    await page.getByRole("button", { name: /^青のピース8・/ }).tap();
    const preview = page.getByRole("img", { name: /^ピース8の向き/ });
    const original = await preview.getAttribute("aria-label");
    await button("回転").tap();
    await expect(preview).not.toHaveAttribute("aria-label", original!);
    const rotated = await preview.getAttribute("aria-label");
    await button("反転").tap();
    await expect(preview).not.toHaveAttribute("aria-label", rotated!);
    await button("反転").tap();
    for (let i = 1; i < (trigon ? 6 : 4); i++) await button("回転").tap();
    await expect(preview).toHaveAttribute("aria-label", original!);
    await button("次の候補").tap();
    await expect(place).toBeEnabled();
    if (trigon) {
      await button("次の候補").tap();
      await expect(page.getByText("2 / 2", { exact: false })).toBeVisible();
      await button("前の候補").tap();
    }
    // 仮置きからテーマを変えても駒を一続きのまま保ち、確定後は同じ外周を強調する。
    const ghost = page.locator("path.blk-ghost");
    const path = await ghost.getAttribute("d");
    expect(path).toMatch(/^M[^MZ]+Z$/);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(ghost).toHaveAttribute("d", path!);
    await expect(place).toBeEnabled();
    await place.tap();
    await expect(page.locator("path.blk-piece")).toHaveCount(1);
    await expect(page.locator(lastMove)).toHaveCount(1);
    await expect(page.locator(lastMove)).toHaveAttribute("d", path!);
    await expect(page.getByRole("status", { name: "かえで の番です" })).toBeVisible();
    await expect(page.locator(".blk-palette-item:enabled")).toHaveCount(0);
  });

  test(`${game} 4人の担当色と残りマスを見ながら縦横の画面で配置できる`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(`/__dev/games/${game}/full?board=1`);
    const colors = page.getByRole("list", { name: "担当色と残りマス数" });
    await expect(colors.getByRole("listitem")).toHaveCount(4);
    await expect(colors).toContainText("とても長い参加者名");
    await expect(colors).toContainText(trigon ? "青 110マス" : "青 89マス");
    // ピースを選ぶたびに盤面が動くと、直後の素早いタップが点から外れてしまう。
    const surface = page.locator(".blk-surface");
    const before = await surface.boundingBox();
    await page.locator(".blk-palette-item:enabled").first().tap();
    await expect(page.locator(".blk-candidate").first()).toBeVisible();
    expect(await surface.boundingBox()).toEqual(before);

    const place = page.getByRole("button", { name: "ここに置く" });
    for (const [width, height] of [[390, 844], [639, 844], [640, 844], [844, 390], [568, 320], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await expect(surface).toBeInViewport({ ratio: 0.99 });
      await expect(place).toBeInViewport({ ratio: 0.99 });
      await expect(place).toBeDisabled();
      await expect(colors).toBeInViewport({ ratio: 0.99 });
      await expect.poll(() => page.evaluate(() => {
        const board = document.querySelector("[data-game-board]")!;
        return Math.max(board.scrollWidth - board.clientWidth, board.scrollHeight - board.clientHeight);
      })).toBeLessThanOrEqual(1);
    }
    await tapPoint(page);
    await expect(place).toBeEnabled();
    await place.tap();
    await expect(page.locator(lastMove)).toHaveCount(1);
    await expect(colors).toContainText(trigon ? "青 109マス" : "青 88マス");
    await expect(colors.locator('[aria-current="true"]')).toContainText("とても長い参加者名");
  });
}
