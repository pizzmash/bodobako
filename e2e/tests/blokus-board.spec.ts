import { expect, test } from "@playwright/test";

for (const game of ["blokus", "blokus-trigon"]) {
  test(`${game} 中盤では直前のピースだけを強調し、次の確定で強調を移す`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
    await page.goto(`/__dev/games/${game}/midgame?board=1`);
    const last = page.locator(".blk-cell-last-piece, .bkt-last-piece");
    const pieces = page.locator("path.blk-piece");
    await expect(pieces).toHaveCount(32);
    await expect(last).toHaveCount(1);
    const previous = await last.getAttribute("d");
    expect(previous).toMatch(/^M[^MZ]+Z$/);
    await expect(pieces.last()).toHaveAttribute("d", previous!);
    const pulse = await last.evaluate(cell => {
      const [animation] = cell.getAnimations();
      const timing = animation.effect!.getTiming();
      animation.pause();
      animation.currentTime = 0;
      const bright = getComputedStyle(cell).fillOpacity;
      animation.currentTime = Number(timing.duration) / 2;
      const rest = getComputedStyle(cell).fillOpacity;
      return { loops: timing.iterations === Infinity, changes: bright !== rest };
    });
    expect(pulse).toEqual({ loops: true, changes: true });

    // キーボードで候補を確認中は、一手前の表示が残る。
    await page.getByRole("button", { name: /^青のピース1・/ }).press("Enter");
    const candidate = page.getByRole("button", { name: /^配置候補/ }).first();
    await candidate.focus();
    await expect(page.locator(".blk-ghost")).toHaveCount(1);
    const ghost = await page.locator(".blk-ghost").getAttribute("d");
    await expect(last).toHaveAttribute("d", previous!);
    const target = (await candidate.boundingBox())!;
    await candidate.press("Enter");
    await expect(pieces).toHaveCount(33);
    await expect(last).toHaveCount(1);
    await expect(last).toHaveAttribute("d", ghost!);
    const placed = (await last.boundingBox())!;
    expect(placed.x).toBeLessThan(target.x + target.width / 2);
    expect(placed.x + placed.width).toBeGreaterThan(target.x + target.width / 2);
    expect(placed.y).toBeLessThan(target.y + target.height / 2);
    expect(placed.y + placed.height).toBeGreaterThan(target.y + target.height / 2);
    await expect(last).toHaveCSS("animation-iteration-count", "infinite");

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await expect(last).toHaveCSS("animation-name", "none");
    await expect(last).toHaveCSS("stroke", "rgb(255, 255, 255)");
    await expect(last).toBeVisible();
  });
}
