import { startPair } from "../fixtures/room";
import { test, expect, type BrowserContext } from "@playwright/test";

// -------------------------------------------------------------------------
// ブロックストライゴン ゲームフロー（2タブ使用）
// -------------------------------------------------------------------------

/** 2人のプレイヤーでブロックストライゴンを開始し、ページとコンテキストを返す */
async function startBlokusTrigonGame(browser: {
  newContext: () => Promise<BrowserContext>;
}) {
  const { pageA, pageB, contextA, contextB } = await startPair(browser, "ブロックストライゴン");

  // ゲーム開始を確認: BlokusLogo (.blk-logo) とピースパレットが表示される
  await expect(pageA.locator(".blk-logo")).toBeVisible({ timeout: 10_000 });
  await expect(pageB.locator(".blk-logo")).toBeVisible({ timeout: 10_000 });

  return { pageA, pageB, contextA, contextB };
}

test.describe("ブロックストライゴン", () => {
  test("2人でゲームを開始するとボードが表示される", async ({ browser }) => {
    const { pageA, pageB, contextA, contextB } =
      await startBlokusTrigonGame(browser);

    // 両タブにSVGボードが表示される
    const svgBoardA = pageA.locator("svg.select-none");
    const svgBoardB = pageB.locator("svg.select-none");
    await expect(svgBoardA).toBeVisible({ timeout: 10_000 });
    await expect(svgBoardB).toBeVisible({ timeout: 10_000 });

    // ピースパレットが表示される（少なくとも1つのピースボタンがある）
    await expect(pageA.locator("button.blk-palette-item").first()).toBeVisible();
    await expect(pageB.locator("button.blk-palette-item").first()).toBeVisible();

    await contextA.close();
    await contextB.close();
  });

  test("ピースパレットにピースが表示される", async ({ browser }) => {
    const { pageA, contextA, contextB } =
      await startBlokusTrigonGame(browser);

    // 2人プレイでは各プレイヤーが2色を担当するため、各色22個 × 2色 = 44個のピースボタン
    const pieceBtnsA = pageA.locator("button.blk-palette-item");
    await expect(pieceBtnsA).toHaveCount(44);

    // 「残り」テキストが表示される（2色分あるので .first() で取得）
    await expect(pageA.getByText(/残り \d+ 個/).first()).toBeVisible();

    await contextA.close();
    await contextB.close();
  });

  test("ピースを選択してボードに配置できる", async ({ browser }) => {
    const { pageA, pageB, contextA, contextB } =
      await startBlokusTrigonGame(browser);

    const currentPage = await pageA.getByRole("status", { name: /^あなたの番/ }).isVisible() ? pageA : pageB;
    const piece = currentPage.getByRole("button", { name: /^青のピース1・/ });
    await piece.click();
    await expect(piece).toHaveAttribute("aria-pressed", "true");
    const controls = currentPage.getByRole("group", { name: "配置の調整" });
    await expect(controls.getByText("向き 1 / 2")).toBeVisible();

    // 初手の開始マスは下向き。上向きのまま確定できず、回転すると候補が現れる。
    const candidate = currentPage.getByRole("button", { name: /^配置候補/ });
    await expect(candidate).toHaveCount(0);
    await controls.getByRole("button", { name: "回転" }).click();
    await expect(controls.getByText("向き 2 / 2")).toBeVisible();
    await candidate.hover();
    await expect(currentPage.locator(".blk-ghost")).toHaveCount(1);
    await candidate.click();
    await expect(piece).toBeDisabled();
    await expect(piece).toHaveAttribute("aria-pressed", "false");
    for (const page of [pageA, pageB]) {
      await expect(page.locator(".bkt-last-piece")).toHaveCount(1);
    }

    await contextA.close();
    await contextB.close();
  });
});
