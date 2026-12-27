import { joinRoom, setupPlayer, startPair } from "../fixtures/room";
import { expect, test, type Page } from "@playwright/test";

// -------------------------------------------------------------------------
// 再接続テスト
// -------------------------------------------------------------------------

test.describe("再接続", () => {
  test("ページリロード後もルームに留まる（待機室）", async ({ page }) => {
    await setupPlayer(page, "Alice");
    await page.getByLabel("あいうえバトルのルームを作成").click();

    // ルームページへの遷移を待つ
    await expect(page).toHaveURL(/\/room\/[A-Z0-9]{4}/, { timeout: 15_000 });
    const url = page.url();

    // ページをリロード
    await page.reload();

    // 同じルームページに留まっている（sessionToken で再接続）
    await expect(page).toHaveURL(url, { timeout: 15_000 });

    // ルームの待機室または接続中の表示がある
    // （ページが crash せず、ロビーにリダイレクトされていない）
    await expect(page.getByRole("button", { name: "退出する" })).toBeVisible({ timeout: 15_000 });
  });

  test("ゲーム中にページをリロードしてもゲームに復帰できる", async ({ browser }) => {
    // タブ A: Alice がルームを作成
    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();
    await setupPlayer(pageA, "Alice");
    await pageA.getByLabel("あいうえバトルのルームを作成").click();
    await expect(pageA).toHaveURL(/\/room\/[A-Z0-9]{4}/, { timeout: 15_000 });
    const code = pageA.url().match(/\/room\/([A-Z0-9]{4})/)?.[1]!;

    // タブ B: Bob が参加
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    await setupPlayer(pageB, "Bob");
    await pageB.getByRole("textbox", { name: "ルームコード入力" }).fill(code);
    await pageB.getByRole("button", { name: "ルームに参加" }).click();
    await expect(pageA.getByText("Bob")).toBeVisible({ timeout: 10_000 });

    // ロビー・待機室にもゲーム名があるため、盤面の見出しで起動と復帰を確認する。
    const title = (page: Page) => page.locator('[data-game-board="aiuebattle"]')
      .getByRole("heading", { name: "あいうえバトル", exact: true });
    await pageA.getByRole("button", { name: "ゲーム開始" }).click();
    await expect(title(pageA)).toBeVisible({ timeout: 10_000 });
    await expect(title(pageB)).toBeVisible({ timeout: 10_000 });

    // Alice（タブ A）がリロード
    await pageA.reload();

    // リロード後、同じルームページに留まっている
    await expect(pageA).toHaveURL(`/room/${code}`, { timeout: 15_000 });

    // ゲームボードが復帰している（「ゲーム状態を読み込み中...」でフリーズしていない）
    await expect(title(pageA)).toBeVisible({ timeout: 15_000 });

    // タブ B（Bob）もリロードしてゲームに復帰できる
    await pageB.reload();
    await expect(pageB).toHaveURL(`/room/${code}`, { timeout: 15_000 });
    await expect(title(pageB)).toBeVisible({ timeout: 15_000 });

    await contextA.close();
    await contextB.close();
  });
});

test("同じ席が別タブのロビーから再入室しても本人の盤面が復元される", async ({ browser }) => {
  const { pageA, pageB, contextA, contextB, code } = await startPair(browser, "ブラフィット");
  try {
    await pageB.getByRole("button", { name: "指し値 5 を選ぶ", exact: true }).click();
    await pageB.getByRole("button", { name: "5 を伏せる" }).click();
    await expect(pageA.locator(".bf-phase")).toContainText("1 / 2");

    const second = await contextB.newPage();
    await second.goto("/");
    await joinRoom(second, code);
    await expect(second.locator(".bf-phase")).toContainText("1 / 2");
    await expect(second.locator(".bf-secret b")).toHaveText("5");
    await expect(pageA.locator(".bf-secret")).toHaveCount(0);

    await pageB.close();
    await pageA.getByRole("button", { name: "指し値 3 を選ぶ", exact: true }).click();
    await pageA.getByRole("button", { name: "3 を伏せる" }).click();
    await expect(second.locator(".bf-phase")).toContainText("争奪戦");
  } finally {
    await Promise.all([contextA.close(), contextB.close()]);
  }
});
