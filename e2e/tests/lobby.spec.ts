import { expect, test } from "@playwright/test";

// -------------------------------------------------------------------------
// ロビー基本操作テスト
// -------------------------------------------------------------------------

test("ヘッダーのロゴからロビーの先頭に戻れる", async ({ page }) => {
  await page.goto("/#games");
  const brand = page.getByRole("link", { name: "ボド箱", exact: true });
  await expect(brand.getByRole("img", { name: "ボド箱" })).toBeVisible();
  await expect.poll(() => brand.locator("img").evaluateAll(
    images => images.every(image => image instanceof HTMLImageElement && image.naturalWidth > 0),
  )).toBe(true);
  await brand.click();
  await expect(page).toHaveURL(/#lobby$/);
});

test.describe("ロビー - 初回の名前入力", () => {
  test("名前未入力ではゲームを始めるボタンが無効", async ({ page }) => {
    await page.goto("/");

    const nameInput = page.getByRole("textbox", { name: "プレイヤー名入力" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("ボド箱");
    await expect(nameInput).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const okBtn = page.getByRole("button", { name: "ゲームを始める" });
    await expect(okBtn).toBeDisabled();
  });

  test("名前入力後にゲームを始めるボタンが有効になる", async ({ page }) => {
    await page.goto("/");

    const nameInput = page.getByRole("textbox", { name: "プレイヤー名入力" });
    await nameInput.fill("Alice");

    const okBtn = page.getByRole("button", { name: "ゲームを始める" });
    await expect(okBtn).toBeEnabled();
  });

  test("名前を設定すると localStorage に保存される", async ({ page }) => {
    await page.goto("/");

    const nameInput = page.getByRole("textbox", { name: "プレイヤー名入力" });
    await nameInput.fill("Alice");
    await page.getByRole("button", { name: "ゲームを始める" }).click();

    const stored = await page.evaluate(() => localStorage.getItem("bodobako:playerName"));
    expect(stored).toBe("Alice");
  });

  test("名前設定後はルームコードで参加できる", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("textbox", { name: "プレイヤー名入力" }).fill("Alice");
    await page.getByRole("button", { name: "ゲームを始める" }).click();

    await expect(page.getByRole("textbox", { name: "プレイヤー名入力" })).not.toBeVisible();
    await expect(page.getByRole("textbox", { name: "ルームコード入力" })).toBeVisible();
    await expect(page.getByLabel("あいうえバトルのルームを作成")).toBeVisible();
  });

  test("名前より先にゲームを選び、確認画面からそのまま待機室を作れる", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    const game = page.getByRole("button", { name: "コヨーテのルームを作成" });
    await game.click();
    const choice = page.getByRole("dialog", { name: "コヨーテのルームを作成" });
    await expect(choice).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(game).toBeFocused();
    await game.click();
    await choice.getByRole("textbox", { name: "プレイヤー名入力" }).fill("  星空  ");
    await choice.getByRole("button", { name: "ルームを作成" }).click();
    const waiting = page.getByRole("dialog", { name: "コヨーテの待機室" });
    await expect(waiting.getByRole("list", { name: "参加者一覧" })).toContainText("星空");
    await expect(waiting.getByRole("button", { name: "ゲーム開始" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(waiting).toBeVisible();
    await waiting.getByRole("button", { name: "退出する" }).click();
    await expect(page.getByRole("button", { name: "名前を変更: 星空" })).toBeVisible();
  });

  test("画像が読めなくても、狭い画面と拡大表示で名前を決めてゲームを選べる", async ({ page }) => {
    await page.route("**/lobby/*.webp", route => route.abort());
    await page.goto("/");
    const input = page.getByRole("textbox", { name: "プレイヤー名入力" });
    await input.waitFor();
    for (const width of [1069, 1068, 834, 833, 735, 734, 640, 639, 481, 480, 320]) {
      await page.setViewportSize({ width, height: 640 });
      await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await input.fill("あおい");
    await input.press("Enter");
    await page.getByRole("button", { name: "コヨーテのルームを作成" }).click();
    await expect(page.getByRole("dialog", { name: "コヨーテの待機室" })).toBeVisible();
    await page.getByRole("button", { name: "退出する" }).click();
  });
});

test.describe("ロビー - ゲーム一覧", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.getByRole("textbox", { name: "プレイヤー名入力" }).fill("Alice");
    await page.getByRole("button", { name: "ゲームを始める" }).click();
    await expect(page.getByRole("textbox", { name: "プレイヤー名入力" })).not.toBeVisible();
  });

  test("ゲーム一覧に複数ゲームが表示される", async ({ page }) => {
    // 実装済みゲームの確認
    await expect(page.getByLabel("あいうえバトルのルームを作成")).toBeVisible();
    await expect(page.getByLabel("シティチェイスのルームを作成")).toBeVisible();
    await expect(page.getByLabel("音速飯点のルームを作成")).toBeVisible();
  });

  test("ルーム作成ボタンをクリックするとルームページに遷移する", async ({ page }) => {
    await page.getByLabel("あいうえバトルのルームを作成").click();

    // /room/:code に遷移する
    await expect(page).toHaveURL(/\/room\/[A-Z0-9]{4}/);
  });

  test("ページの移動と全角検索ができ、待機室から戻っても検索語を維持する", async ({ page }) => {
    const catalog = page.getByRole("region", { name: "ゲーム一覧" });
    await catalog.getByRole("button", { name: "次のページ" }).click();
    await expect(catalog).toBeFocused();
    await expect(catalog.getByRole("button", { name: "2ページ目" })).toHaveAttribute("aria-current", "page");
    const search = catalog.getByRole("searchbox");
    await search.fill("見つからない名前");
    await expect(catalog.getByRole("status")).toContainText("該当するゲームが見つかりませんでした");
    await search.fill(" Ｃｏｙｏｔｅ ");
    await expect(catalog.getByRole("article")).toHaveCount(1);
    await catalog.getByRole("button", { name: "コヨーテのルームを作成" }).click();
    await page.getByRole("button", { name: "退出する" }).click();
    await expect(search).toHaveValue(" Ｃｏｙｏｔｅ ");
    await search.clear();
    await expect(catalog.getByRole("button", { name: "1ページ目" })).toHaveAttribute("aria-current", "page");
  });

  test("ゲストの名前編集とマイページをキーボードで操作できる", async ({ page }) => {
    const name = page.getByRole("button", { name: "名前を変更: Alice" });
    const field = page.getByRole("textbox", { name: "プレイヤー名編集" });
    await name.click();
    await field.fill("取り消す");
    await field.press("Escape");
    await name.click();
    await field.fill("すずめ");
    await field.press("Enter");
    const menu = page.getByRole("button", { name: "アカウントメニューを開く" });
    await menu.press("Enter");
    const drawer = page.getByRole("dialog", { name: "アカウントメニュー" });
    await expect(drawer.getByRole("button", { name: "Googleアカウントでサインイン" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await page.reload();
    await expect(page.getByRole("button", { name: "名前を変更: すずめ" })).toBeVisible();
  });

  test("ルームコードを入力して参加ボタンをクリックできる", async ({ page }) => {
    const codeInput = page.getByRole("textbox", { name: "ルームコード入力" });
    await expect(codeInput).toBeVisible();

    const joinBtn = page.getByRole("button", { name: "ルームに参加" });
    await expect(joinBtn).toBeVisible();
  });
});

test.describe("ロビー - localStorage からの復元", () => {
  test("localStorageに名前があれば直接ロビーが表示される", async ({ page }) => {
    // localStorageを事前に設定
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("bodobako:playerName", "Bob"));
    await page.reload();

    // モーダルが表示されない
    await expect(page.getByRole("textbox", { name: "プレイヤー名入力" })).not.toBeVisible();

    // ゲーム一覧が表示される
    await expect(page.getByLabel("あいうえバトルのルームを作成")).toBeVisible();
  });
});
