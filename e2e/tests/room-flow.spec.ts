import { setupPlayer } from "../fixtures/room";
import { ports } from "../../scripts/ports";
import { expect, test } from "@playwright/test";

// -------------------------------------------------------------------------
// ルーム作成・参加・退出フローテスト（2タブ使用）
// -------------------------------------------------------------------------

test.describe("ルーム作成・参加フロー", () => {
  test("ルームを作成すると /room/:code に遷移する", async ({ page }) => {
    await setupPlayer(page, "Alice");

    await page.getByLabel("あいうえバトルのルームを作成").click();

    await expect(page).toHaveURL(/\/room\/[A-Z0-9]{4}/);
  });

  test("ルームコードで別タブから参加できる", async ({ browser }) => {
    // タブ A でルームを作成
    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();
    await setupPlayer(pageA, "Alice");
    await pageA.getByLabel("あいうえバトルのルームを作成").click({ force: true });
    await expect(pageA).toHaveURL(/\/room\/[A-Z0-9]{4}/);

    const code = pageA.url().match(/\/room\/([A-Z0-9]{4})/)?.[1]!;

    // タブ B でルームに参加
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    await setupPlayer(pageB, "Bob");

    const codeInput = pageB.getByRole("textbox", { name: "ルームコード入力" });
    await codeInput.fill(code);
    await pageB.getByRole("button", { name: "ルームに参加" }).click({ force: true });

    // タブ B が /room/:code に遷移する
    await expect(pageB).toHaveURL(`/room/${code}`);

    // タブ A でも Bob が表示される
    await expect(pageA.getByText("Bob")).toBeVisible({ timeout: 10_000 });

    await contextA.close();
    await contextB.close();
  });

  test("退出ボタンでロビーに戻る", async ({ page }) => {
    await setupPlayer(page, "Alice");
    await page.getByLabel("あいうえバトルのルームを作成").click();
    await expect(page).toHaveURL(/\/room\/[A-Z0-9]{4}/);

    // 退出ボタンをクリック
    const leaveBtn = page.getByRole("button", { name: "退出する" });
    await expect(leaveBtn).toBeVisible({ timeout: 10_000 });
    await leaveBtn.click();

    // ロビーに戻る
    await expect(page).toHaveURL("/");
  });

  test("ヘッダーからゲーム一覧に移動した後も、ブラウザで戻るときに退出を取り消せる", async ({ page }) => {
    await setupPlayer(page, "Alice");
    await page.getByRole("link", { name: "ゲーム一覧" }).click();
    await expect(page.getByRole("region", { name: "ゲーム一覧" })).toBeFocused();
    await page.getByRole("button", { name: "コヨーテのルームを作成" }).click();
    const waiting = page.getByRole("dialog", { name: "コヨーテの待機室" });
    await expect(waiting).toBeVisible();
    const roomURL = page.url();
    const confirmation = page.waitForEvent("dialog").then(async dialog => {
      await dialog.dismiss();
      return dialog.message();
    });
    await page.goBack();
    expect(await confirmation).toContain("退出");
    await expect(page).toHaveURL(roomURL);
    await expect(waiting).toBeVisible();
    await waiting.getByRole("button", { name: "退出する" }).click();
    await expect(page).toHaveURL("/");
  });

  test("招待ボタンはホストの待機室でのみ表示される", async ({ browser }) => {
    // タブ A（ホスト）
    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();
    await setupPlayer(pageA, "Alice");
    await pageA.getByLabel("あいうえバトルのルームを作成").click();
    await expect(pageA).toHaveURL(/\/room\/[A-Z0-9]{4}/);

    const code = pageA.url().match(/\/room\/([A-Z0-9]{4})/)?.[1]!;

    // E2Eでは未ログイン状態のためホストでも表示されない
    await expect(pageA.getByRole("button", { name: "フレンドを招待" })).toHaveCount(0);

    // タブ B（参加者）
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    await setupPlayer(pageB, "Bob");
    await pageB.getByRole("textbox", { name: "ルームコード入力" }).fill(code);
    await pageB.getByRole("button", { name: "ルームに参加" }).click();
    await expect(pageB).toHaveURL(`/room/${code}`);

    // 参加者側には招待ボタンが表示されない
    await expect(pageB.getByRole("button", { name: "フレンドを招待" })).toHaveCount(0);

    await contextA.close();
    await contextB.close();
  });

});

test.describe("ルームページ - 直接アクセス", () => {
  test("/room/:code に直接アクセスして参加できる", async ({ page }) => {
    // まずルームを API で作成する
    const sessionToken = crypto.randomUUID();
    const res = await page.request.post(`${ports(true).apiURL}/rooms`, {
      data: { playerName: "Alice", gameId: "aiuebattle", sessionToken },
      headers: { "Content-Type": "application/json" },
    });
    expect(res.ok()).toBe(true);
    const { code } = await res.json();

    // Bob として /room/:code に直接アクセス
    await page.goto(`/room/${code}`);

    const nameInput = page.getByRole("textbox", { name: "プレイヤー名入力" });
    await expect(nameInput).toHaveCount(1);
    await expect(page.getByRole("main")).toContainText(code);
    await nameInput.fill("Bob");
    await nameInput.press("Enter");
    const players = page.getByRole("list", { name: "参加者一覧" });
    await expect(players).toContainText("Bob");
    await expect(players).toContainText("Alice");
    await expect(page).toHaveURL(`/room/${code}`);
  });
});
