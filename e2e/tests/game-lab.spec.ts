import { expect, test } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("Game Lab は対戦接続なしで視点を変更し、追加した手を戻せる", async ({ page }) => {
  const rooms: string[] = [];
  page.on("websocket", ws => { if (ws.url().includes("/rooms/")) rooms.push("ws"); });
  page.on("request", req => { if (new URL(req.url()).pathname.startsWith("/rooms")) rooms.push("http"); });
  await page.goto("/__dev/games/bluffit/duel");
  const board = page.frameLocator("iframe");
  const viewer = page.getByLabel("視点");
  const turn = board.getByRole("button", { name: "相手の伏せ札をめくる" });
  await expect(turn).toBeEnabled({ timeout: 10_000 });
  await viewer.selectOption("c");
  await expect(board.getByLabel("伏せ札", { exact: true })).toHaveCount(2);
  await expect(turn).toHaveCount(0);
  await page.getByText("この席から見える状態").click();
  await expect(page.locator("pre")).toContainText('"bid": 2');
  await expect(page.locator("pre")).not.toContainText('"bids":');
  await viewer.selectOption("b");
  await turn.click();
  await expect(board.getByText("かえで が奪取！")).toBeVisible();
  await page.getByLabel("画面サイズ").selectOption("390x844");
  // 画面の回転で一騎打ちの結果が消えず、閉じた後も確定済みの札と次の手番が残る。
  await expect(board.locator("button").filter({ hasText: /^プレイヤー$/ })).toHaveCount(1);
  await expect(board.getByText("かえで が奪取！")).toBeVisible();
  await board.getByRole("button", { name: "テーブルへ" }).click();
  await expect(board.getByRole("button", { name: /あなた 9 点を確保/ })).toBeVisible();
  await expect(board.getByRole("status")).toHaveText("すみれ の手番です");
  await page.getByRole("button", { name: "1手戻す" }).click();
  await expect(turn).toBeEnabled();
  await turn.click();
  await expect(board.getByText("かえで が奪取！")).toBeVisible();
  await page.getByRole("button", { name: "初期化" }).click();
  await expect(turn).toBeEnabled();
  await expect(page.getByRole("button", { name: "1手戻す" })).toBeDisabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(rooms).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key =>
    key.startsWith("game-logs-") || key.startsWith("bodobako:session")))).toEqual([]);
});

test("観戦中から現手番へ視点を変えて宣言し、元の席でも反映を確認できる", async ({ page }) => {
  await page.goto("/__dev/games/coyote/eliminated?size=390x844");
  const board = page.frameLocator("iframe");
  await expect(board.getByLabel("コヨーテの対戦").getByText("観戦中", { exact: true })).toBeVisible();
  const viewer = page.getByLabel("視点");
  await viewer.selectOption("b");
  await board.getByLabel("宣言する数", { exact: true }).fill("7");
  await board.getByRole("button", { name: "7を宣言", exact: true }).click();
  const status = board.locator(".cy-current-status");
  await expect(status).toBeVisible();
  await expect(status).toContainText("すみれの番");
  await viewer.selectOption("a");
  await expect(board.getByLabel("コヨーテの対戦").getByText("観戦中", { exact: true })).toBeVisible();
  await expect(status).toBeVisible();
  await expect(status).toContainText("かえでの宣言");
  await expect(status.locator("b")).toHaveText("7");
  await page.getByLabel("局面").selectOption("/__dev/games/hyper-robot/solving");
  await board.getByRole("button", { name: /ギブアップ/ }).click();
  await board.getByRole("button", { name: "ギブアップする", exact: true }).click();
  await expect(board.getByRole("heading", { name: /かえで.*解答中/ })).toBeVisible();
});
