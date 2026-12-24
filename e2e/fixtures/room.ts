import { expect, test, type Browser, type Page } from "@playwright/test";

// 新規の BrowserContext ごとに名前を設定する。入力失敗を握りつぶさない。
export async function setupPlayer(page: Page, name: string) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const input = page.getByRole("textbox", { name: "プレイヤー名入力" });
  await input.fill(name);
  await page.getByRole("button", { name: "ゲームを始める" }).click();
  await expect(input).not.toBeVisible();
}

export async function createRoom(page: Page, game: string) {
  await page.getByRole("searchbox", { name: "ゲーム検索" }).fill(game);
  await page.getByLabel(`${game}のルームを作成`, { exact: true }).click();
  await expect(page).toHaveURL(/\/room\/[A-Z0-9]{4}$/);
  return page.url().slice(-4);
}

export async function joinRoom(page: Page, code: string) {
  await page.getByRole("textbox", { name: "ルームコード入力" }).fill(code);
  await page.getByRole("button", { name: "ルームに参加", exact: true }).click();
  await expect(page).toHaveURL(`/room/${code}`);
}

export async function startMatch(pages: Page[], game: string, names: string[]) {
  if (pages.length !== names.length) throw new Error("各プレイヤーに名前が必要です");
  await Promise.all(pages.map((page, i) => setupPlayer(page, names[i])));
  const [host, ...others] = pages;
  const code = await createRoom(host, game);
  for (const [i, page] of others.entries()) {
    await joinRoom(page, code);
    await expect(host.getByText(names[i + 1], { exact: true })).toBeVisible();
  }
  await host.getByRole("button", { name: "ゲーム開始", exact: true }).click();
  return code;
}

export async function startPair(browser: Pick<Browser, "newContext">, game: string) {
  const [contextA, contextB] = await Promise.all([browser.newContext(), browser.newContext()]);
  try {
    const [pageA, pageB] = await Promise.all([contextA.newPage(), contextB.newPage()]);
    const code = await startMatch([pageA, pageB], game, ["Alice", "Bob"]);
    return { pageA, pageB, contextA, contextB, code };
  } catch (error) {
    await Promise.allSettled([contextA.close(), contextB.close()]);
    throw error;
  }
}

/** 同じゲームを繰り返し検証するファイル用。失敗時にも両方のタブを閉じる。 */
export function pairTest(game: string) {
  return test.extend<{ pair: Awaited<ReturnType<typeof startPair>> }>({
    pair: async ({ browser }, runTest) => {
      const pair = await startPair(browser, game);
      try {
        await runTest(pair);
      } finally {
        await Promise.all([pair.contextA.close(), pair.contextB.close()]);
      }
    },
  });
}
