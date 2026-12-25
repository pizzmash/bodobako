import { expect, test, type Page } from "@playwright/test";
import { startMatch } from "../fixtures/room";

const phone = { hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } };
test.use({ ...phone, contextOptions: { reducedMotion: "reduce" } });

test("音速飯点はゲーム内で相手の残数を確認し、端の札もスクロールせずに出せる", async ({ page, browser }) => {
  const other = await browser.newPage({ ...phone, viewport: { width: 390, height: 844 } });
  const board = (seat: Page) => seat.locator('[data-game-board="sonic-restaurant"]');
  const rivals = (seat: Page) => board(seat).getByRole("list", { name: "相手の手札" });
  const ingredient = (seat: Page, card: string) =>
    board(seat).getByRole("button", { name: new RegExp(`^${card} [1-9]`) });
  // 全札を配り切る。具材は実際に持つ席から出し、残りの枚数を両席で照合する。
  const play = async (card: string) => {
    const [actor, peer] = await ingredient(page, card).count() ? [page, other] : [other, page];
    const remaining = Number((await rivals(peer).innerText()).match(/(\d+)枚/)?.[1]);
    await ingredient(actor, card).tap();
    await expect(rivals(peer)).toContainText(`${remaining - 1}枚`);
    await expect(board(actor).locator("footer")).toContainText(`${remaining - 1}枚`);
  };

  try {
    await startMatch([page, other], "音速飯点", ["あおい", "かえで"]);
    const menu = board(page).getByRole("button", { name: "お品書き" });
    await expect(menu).toBeEnabled({ timeout: 15_000 });
    for (const seat of [page, other]) {
      await expect(rivals(seat)).toContainText("30枚");
      const keys = board(seat).locator("footer button");
      await expect(keys).toHaveCount(14);
      await expect(keys.first()).toBeInViewport({ ratio: 1 });
      await expect(keys.last()).toBeInViewport({ ratio: 1 });
    }
    const noodles = board(page).getByRole("button", { name: /^メン / });
    await expect(noodles).toBeDisabled();
    const before = await noodles.boundingBox();
    await menu.tap();
    const recipes = board(page).getByRole("list", { name: "お品書き" });
    await expect(recipes.getByRole("listitem")).toHaveCount(12);
    expect(await noodles.boundingBox()).toEqual(before);
    await play("ラー");
    await expect(recipes.getByRole("listitem").filter({ hasText: /^ラーメン/ }).getByLabel("作れる料理")).toBeVisible();
    await board(page).getByRole("button", { name: "閉じる" }).tap();
    await expect(board(page).getByRole("status")).toContainText("ラーメン");
    expect(await noodles.boundingBox()).toEqual(before);
    await play("メン");
    await expect(board(other).getByText("完成: ラーメン！")).toBeVisible();

    await play("チャー");
    await expect(board(page).getByRole("status")).toContainText("チャーハン");
    await play("とりけし");
    await expect(board(page).getByRole("status")).toContainText("とりけし");
  } finally {
    await other.close();
  }
});

test("音速飯点のカウントダウン中に退出があれば、ゲームタブに戻り6人分の結果と再戦を表示する", async ({ page, browser }) => {
  const others = await Promise.all(Array.from({ length: 5 }, () => browser.newPage(phone)));
  try {
    await startMatch([page, ...others], "音速飯点", ["あおい", "かえで", "すみれ", "なつ", "ゆい", "たくみ"]);
    await expect(page.locator(".sr-countdown-number")).toBeVisible();
    await page.getByRole("button", { name: "プレイヤー", exact: true }).tap();
    const leaving = others[4];
    leaving.once("dialog", dialog => dialog.accept());
    await leaving.goBack();

    const ranks = page.getByRole("list", { name: "最終順位" });
    const entries = ranks.getByRole("listitem");
    await expect(entries).toHaveCount(6);
    await expect(page.getByRole("button", { name: "ゲーム", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(await page.locator(".sr-countdown-number, .sr-impact-text").count()).toBe(0);
    const restart = page.getByRole("button", { name: "もう一度プレイ" });
    for (const viewport of [phone.viewport, { width: 568, height: 320 }]) {
      await page.setViewportSize(viewport);
      await expect(entries.first()).toBeInViewport({ ratio: .99 });
      await expect(entries.last()).toBeInViewport({ ratio: .99 });
      await expect(restart).toBeInViewport({ ratio: .99 });
    }
    await restart.tap();
    await page.getByRole("dialog").getByRole("button", { name: "閉じる" }).tap();
    await page.getByRole("button", { name: "ロビーに戻る" }).tap();
    await expect(page).toHaveURL("/");
  } finally {
    await Promise.all(others.map(other => other.close()));
  }
});

test("ニャーメンズは横画面でも全員の確認状況を見ながら準備できる", async ({ page }) => {
  await page.setViewportSize({ width: 520, height: 320 });
  await page.goto("/__dev/games/nyamens/full?board=1");
  const board = page.locator('[data-game-board="nyamens"]');
  const others = board.getByRole("list", { name: "他のプレイヤー" });
  const ready = board.getByRole("button", { name: "準備完了" });
  await expect(others.getByRole("listitem")).toHaveCount(4);
  await expect(others).toBeInViewport({ ratio: 1 });
  await expect(ready).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 480, height: 320 });
  await expect(others).toBeInViewport({ ratio: .99 });
  await expect(ready).toBeInViewport({ ratio: .99 });
  await ready.tap();
  await expect(board.getByRole("button", { name: /待機中/ })).toBeDisabled();
});

test("ニャーメンズで手札を選び直し、回転後も公開カードを合法な列に置いて補充できる", async ({ page }) => {
  await page.goto("/__dev/games/nyamens/selection?board=1");
  const board = page.locator('[data-game-board="nyamens"]');
  const hand = board.getByRole("group", { name: "自分の手札" });
  const confirm = board.getByRole("button", { name: /修理を確定する/ });
  const card = hand.getByRole("button", { name: "27" });

  await expect(board.getByRole("list", { name: "他のプレイヤー" })).toContainText("手札6枚");
  await expect(hand.getByRole("button")).toHaveCount(6);
  await expect(confirm).toBeInViewport({ ratio: 1 });
  await card.tap();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await card.tap();
  await expect(card).toHaveAttribute("aria-pressed", "false");
  await card.tap();
  await expect(confirm).toBeDisabled();
  await hand.getByRole("button", { name: "13" }).tap();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(confirm).toBeInViewport({ ratio: 1 });
  await confirm.tap();
  await page.setViewportSize(phone.viewport);

  const revealed = board.getByRole("group", { name: "公開カード" });
  const first = revealed.getByRole("button", { name: "27" });
  await first.tap();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await board.getByRole("button", { name: /アップに置く/ }).tap();
  await page.setViewportSize(phone.viewport);
  await revealed.getByRole("button", { name: "13" }).tap();
  await expect(board.getByRole("button", { name: /アップ/ })).toBeDisabled();
  await board.getByRole("button", { name: /ダウンに置く/ }).tap();
  await page.setViewportSize({ width: 568, height: 320 });
  await board.getByRole("button", { name: "山札から引く" }).tap();
  const notice = board.getByText("カードを引きました！");
  await expect(notice).toBeVisible();
  // 固定ヘッダーに引いた札の案内が隠れない。
  expect((await notice.boundingBox())!.y).toBeGreaterThanOrEqual((await board.boundingBox())!.y);
  await board.getByRole("button", { name: "閉じる" }).tap();
  await expect(notice).toHaveCount(0);
  await expect(board.getByText("23枚", { exact: true })).toBeVisible();
});

test("ニャーメンズの追加補充後も7枚の手札の両端を選べ、回転しても選択を維持する", async ({ page }) => {
  await page.goto("/__dev/games/nyamens/bonus?board=1");
  const board = page.locator("[data-game-board]");
  const cards = board.getByRole("group", { name: "自分の手札" }).getByRole("button");
  await expect(cards).toHaveCount(7);
  for (const card of [cards.first(), cards.last()]) {
    await expect(card).toBeInViewport({ ratio: 1 });
    expect((await card.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await card.tap();
  }
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(board.getByRole("status")).toContainText("全体選択: 2枚");
  for (const card of [cards.first(), cards.last()]) {
    await expect(card).toBeInViewport({ ratio: 1 });
    await expect(card).toHaveAttribute("aria-pressed", "true");
  }
  await cards.last().tap();
  await expect(board.getByRole("status")).toContainText("全体選択: 1枚");
});

test("ニャーメンズのゲーム画面で役職と仲間の印を隠し、修理台を見ながら再表示できる", async ({ page }) => {
  await page.goto("/__dev/games/nyamens/repair?board=1");
  const board = page.locator("[data-game-board]");
  const partner = board.getByLabel("仲間のアサシン");
  await expect(partner).toHaveCount(1);
  await board.getByRole("button", { name: "役職と仲間を隠す" }).tap();
  await expect(partner).toHaveCount(0);
  await expect(board.getByText("アサシン", { exact: true })).toHaveCount(0);
  await board.getByRole("group", { name: "公開カード" }).getByRole("button").first().tap();
  const swords = page.getByRole("img", { name: "アサシンの印" });
  await page.getByRole("button", { name: "プレイヤー", exact: true }).tap();
  await expect(swords).toHaveCount(0);
  await page.getByRole("button", { name: "ゲーム", exact: true }).tap();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("button", { name: "プレイヤー", exact: true })).toHaveCount(0);
  await expect(swords).toHaveCount(0);
  await board.getByRole("button", { name: "役職と仲間を表示" }).tap();
  await expect(swords).toHaveCount(2);
  await expect(partner).toHaveCount(1);
  await expect(board.getByRole("button", { name: /アップに置く/ })).toBeEnabled();
  await board.getByRole("button", { name: "役職と仲間を隠す" }).tap();
  await expect(swords).toHaveCount(0);
});
