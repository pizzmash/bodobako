import { expect, test as labTest, type Page } from "@playwright/test";
import { pairTest } from "../fixtures/room";

const test = pairTest("ニャーメンズ");
const ready = (page: Page) => page.getByRole("button", { name: "準備完了" });
const roll = (page: Page) => page.getByRole("button", { name: "サイコロを振る" });
const waiting = (page: Page) => page.getByText(/がサイコロを振っています/);
const selection = (page: Page) => page.getByText(/^必要: [2-5]枚 .*全体選択: 0枚$/);
const draw = (page: Page) => page.getByText("手札補充フェーズ", { exact: true });

async function readyBoth(a: Page, b: Page) {
  await Promise.all([ready(a).click(), ready(b).click()]);
  for (const page of [a, b]) await expect(roll(page).or(waiting(page))).toBeVisible();
  const [duty, other] = await roll(a).isVisible() ? [a, b] : [b, a];
  await expect(roll(duty)).toBeEnabled();
  await expect(waiting(other)).toBeVisible();
  await expect(roll(other)).toHaveCount(0);
  return { duty, other };
}

test.describe("ニャーメンズゲーム", () => {
  test("2人で開始すると各自の役職と準備ボタンが表示される", async ({ pair }) => {
    for (const page of [pair.pageA, pair.pageB]) {
      await expect(page.getByText(/あなたは(隊員|裏切り者)です/)).toBeVisible();
      await expect(ready(page)).toBeEnabled();
    }
  });

  test("全員が準備した後だけ当番がサイコロを振れる", async ({ pair }) => {
    await readyBoth(pair.pageA, pair.pageB);
  });

  test("初回の出目に応じて両席が同じカード選択か補充に移り、担当を復元できる", async ({ pair }) => {
    const { duty, other } = await readyBoth(pair.pageA, pair.pageB);
    await roll(duty).click();
    await expect(selection(duty).or(draw(duty))).toBeVisible();

    if (await selection(duty).isVisible()) {
      const text = await selection(duty).innerText();
      await expect(selection(other)).toHaveText(text);
      await duty.reload();
      await expect(selection(duty)).toHaveText(text);
      await expect(duty.getByRole("button", { name: /修理を確定する/ })).toBeDisabled();
      await expect(other.getByRole("button", { name: /修理を確定する/ })).toHaveCount(0);
    } else {
      // 初回の1・6は空の箱を処理し、当番だけが1枚引く。
      await expect(draw(other)).toBeVisible();
      await expect(other.getByText("▲引く")).toHaveCount(0);
      await duty.reload();
      await expect(duty.getByText("あと 1枚 引いてください")).toBeVisible();
      await expect(duty.getByText("24枚", { exact: true })).toBeVisible();
      await duty.getByText("▲引く").click();
      // イベントの場合は同じ席が続けて引く。どちらの場合も山札は1枚減る。
      await expect(other.getByText("23枚", { exact: true })).toBeVisible();
    }
  });
});

labTest("ニャーメンズの5人卓で修理台と手札を見ながら当番がサイコロを振れる", async ({ page }) => {
  await page.goto("/__dev/games/nyamens/roll?board=1");
  const shop = page.locator(".nya-shop");
  for (const [width, height] of [[1536, 864], [490, 780], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect(shop.getByRole("region", { name: "修理台" })).toBeInViewport({ ratio: .99 });
    await expect(shop.getByRole("group", { name: "自分の手札" })).toBeInViewport({ ratio: .99 });
    await expect(roll(page)).toBeInViewport({ ratio: .99 });
    await expect.poll(() => shop.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  }
  await roll(page).click();
  await expect(shop.getByRole("status")).toContainText("必要: 5枚");
});

// ランダムな出目を引き直さずに、提出人数、確定権限、公開の境界を毎回検査する。
labTest("ニャーメンズで各席が1枚ずつ提出し、当番が確定するまで相手の数字を隠す", async ({ page }) => {
  await page.goto("/__dev/games/nyamens/selection?size=390x844");
  const board = page.frameLocator("iframe");
  const viewer = page.getByLabel("視点");
  const confirm = board.getByRole("button", { name: /修理を確定する/ });
  const mine = board.getByText("27", { exact: true });
  const theirs = board.getByText("17", { exact: true });
  await expect(confirm).toBeDisabled();
  await mine.click();
  await expect(board.getByText("必要: 2枚 / 全体選択: 1枚")).toBeVisible();
  await viewer.selectOption("b");
  await expect(theirs).toBeVisible();
  await expect(mine).toHaveCount(0);
  await expect(confirm).toHaveCount(0);
  await theirs.click();
  await expect(board.getByText("必要: 2枚 / 全体選択: 2枚")).toBeVisible();
  await viewer.selectOption("a");
  await expect(confirm).toBeEnabled();
  await expect(theirs).toHaveCount(0);
  await confirm.click();
  await expect(board.getByRole("heading", { name: "公開カード" })).toBeVisible();
  await expect(mine).toBeVisible();
  await expect(theirs).toBeVisible();
});

labTest("ニャーメンズのオオカミでは選んだ1枚を差し替え、当番は全員が揃うまで確定できない", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/__dev/games/nyamens/wolf?board=1");
  const board = page.locator("[data-game-board]");
  const hand = board.getByRole("group", { name: "自分の手札" });
  const confirm = board.getByRole("button", { name: "修理を確定する" });
  await expect(board.getByRole("heading", { name: /オオカミ/ })).toBeVisible();
  await expect(confirm).toBeInViewport({ ratio: 1 });
  const cards = hand.getByRole("button");
  await cards.first().click();
  await cards.last().click();
  await expect(cards.first()).toHaveAttribute("aria-pressed", "false");
  await expect(cards.last()).toHaveAttribute("aria-pressed", "true");
  await expect(board.getByRole("status")).toContainText("全体選択: 1枚");
  await expect(confirm).toBeDisabled();
});

labTest("ニャーメンズで最後に引いたチューニングを先に処理し、次の当番がシロクマを指名する", async ({ page }) => {
  await page.goto("/__dev/games/nyamens/tuning?size=390x844");
  const viewer = page.getByLabel("視点");
  const board = page.frameLocator("iframe").locator("[data-game-board]");
  const swap = board.getByRole("button", { name: "交換する", exact: true });
  await board.getByRole("button", { name: /修理の内訳/ }).click();
  await expect(board.getByRole("dialog")).toContainText("5 → 7 → 16 → 25");
  await expect(board.getByRole("dialog")).toContainText("次のイベント　シロクマ");
  await page.keyboard.press("Escape");
  await expect(swap).toBeDisabled();
  const up = board.getByRole("button", { name: "アップと交換（25）" });
  await up.click();
  const hand = board.getByRole("group", { name: "自分の手札" });
  await expect(hand.getByRole("button", { name: "13" })).toBeDisabled();
  await hand.getByRole("button", { name: "20" }).click();
  await expect(swap).toBeEnabled();
  await up.click();
  await expect(swap).toBeDisabled();
  await up.click();
  await hand.getByRole("button", { name: "20" }).click();
  await swap.click();
  await expect(board.getByRole("button", { name: "アップ（20）" })).toBeDisabled();
  const targets = board.getByRole("group", { name: "指名候補" });
  await expect(board.getByRole("heading", { name: "シロクマ" })).toBeVisible();
  await expect(targets).toHaveCount(0);
  await viewer.selectOption("c");
  await expect(targets.getByRole("button")).toHaveCount(5);
  await targets.getByRole("button", { name: /自分/ }).click();
  await expect(board.getByRole("button", { name: /とても長い.*を指名/ })).toBeEnabled();
  await targets.getByRole("button", { name: /あおい/ }).click();
  await board.getByRole("button", { name: /あおい.*を指名/ }).click();
  await expect(targets).toHaveCount(0);
  await board.getByRole("group", { name: "公開カード" }).getByRole("button").click();
  await board.getByRole("button", { name: /リサイクルに置く/ }).click();
  await expect(board.getByText("あおいが山札を引いています")).toBeVisible();
  await viewer.selectOption("a");
  await board.getByRole("button", { name: "1枚引く" }).click();
  await board.getByRole("dialog").getByRole("button", { name: "閉じる" }).click();
  await expect(board.getByText(/なつ がサイコロを振っています/)).toBeVisible();
  await viewer.selectOption("d");
  await expect(board.getByRole("button", { name: "サイコロを振る" })).toBeEnabled();
});

labTest("ニャーメンズの投票先は確定前に変更でき、全員の投票後に役職と票を開示する", async ({ page }) => {
  await page.goto("/__dev/games/nyamens/vote?size=390x844");
  const board = page.frameLocator("iframe").locator("[data-game-board]");
  const targets = board.getByRole("group", { name: "投票先" });
  const none = targets.getByRole("button", { name: /無投票/ });
  await targets.getByRole("button", { name: /あおい/ }).click();
  await expect(board.getByRole("button", { name: /あおい.*に投票/ })).toBeEnabled();
  await none.click();
  await expect(targets.getByRole("button", { name: /あおい/ })).toHaveAttribute("aria-pressed", "false");
  await board.getByRole("button", { name: "無投票で確定" }).click();
  await expect(none).toBeDisabled();
  for (const [index, id] of ["b", "c", "d", "e"].entries()) {
    await page.getByLabel("視点").selectOption(id);
    await expect(board.getByText(`${index + 1} / 5 人 投票済み`)).toBeVisible();
    await expect(targets.getByLabel("投票済")).toHaveCount(index + 1);
    await expect(board.getByText("投票結果 / 役職")).toHaveCount(0);
    await targets.getByRole("button", { name: /あおい/ }).click();
    await board.getByRole("button", { name: /あおい.*に投票/ }).click();
  }
  await expect(board.getByText("アサシンを逮捕しました")).toBeVisible();
  await expect(board.getByText("→ 無投票")).toHaveCount(1);
  await expect(board.getByText("→ あおい")).toHaveCount(4);
  await expect(board.getByText("アサシン", { exact: true })).toHaveCount(2);
  await expect(board.getByRole("button", { name: "ロビーに戻る" })).toBeVisible();
});
