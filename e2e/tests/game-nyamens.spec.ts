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
  await expect(board.getByText(/公開カード（配置先を選んでください/)).toBeVisible();
  await expect(mine).toBeVisible();
  await expect(theirs).toBeVisible();
});
