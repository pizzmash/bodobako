import { expect, type Page } from "@playwright/test";
import { pairTest } from "../fixtures/room";

const test = pairTest("ナナ");
const available = (page: Page) => page.locator(".nana-field-card.clickable");
const faceDown = (page: Page) => page.locator(".nana-field-card");
const revealed = (page: Page) => faceDown(page).first().locator("..").locator(".nana-card-revealed");

async function getTurn(a: Page, b: Page) {
  await Promise.all([a, b].map(page => expect(faceDown(page)).toHaveCount(10)));
  const [current, other] = await available(a).count() ? [a, b] : [b, a];
  await expect(available(current)).toHaveCount(10);
  await expect(available(other)).toHaveCount(0);
  return { current, other };
}

async function flip(current: Page, other: Page, count: number) {
  await available(current).first().click();
  await expect(revealed(current)).toHaveCount(count);
  const values = await revealed(current).allTextContents();
  for (const value of values) expect(value).toMatch(/^(?:[1-9]|10)$/);
  await expect(revealed(other)).toHaveText(values);
  return values;
}

test.describe("ナナゲーム", () => {
  test("2人でゲームを開始すると両席に場札・手札・履歴が表示される", async ({ pair }) => {
    for (const page of [pair.pageA, pair.pageB]) {
      await expect(faceDown(page)).toHaveCount(10);
      await expect(faceDown(page).first()).toBeVisible();
      await expect(page.getByText("あなたの手札")).toBeVisible();
      await expect(page.getByText("今ターンのカード")).toBeVisible();
    }
  });

  test("1枚目の公開番号と手番を別の席の再接続後も保つ", async ({ pair }) => {
    const { current, other } = await getTurn(pair.pageA, pair.pageB);
    const values = await flip(current, other, 1);
    await other.reload();
    await expect(revealed(other)).toHaveText(values);
    await expect(available(other)).toHaveCount(0);
    await expect(available(current)).toHaveCount(9);
  });

  test("異なる2枚か同じ2枚に続く3枚目で判定し、手番本人だけが確認できる", async ({ pair }) => {
    const { current, other } = await getTurn(pair.pageA, pair.pageB);
    await flip(current, other, 1);
    const [first, second] = await flip(current, other, 2);
    let success = false;
    if (first === second) {
      await expect(current.getByRole("button", { name: /確認して/ })).toHaveCount(0);
      const values = await flip(current, other, 3);
      success = values[2] === first;
    }
    await expect(available(current)).toHaveCount(0);
    await expect(other.getByRole("button", { name: /確認して/ })).toHaveCount(0);
    await current.getByRole("button", {
      name: success ? "確認してセット獲得" : "確認してターン終了",
    }).click();
    if (success && first === "7") {
      await expect(current.getByText("あなたの勝ちです！")).toBeVisible();
    } else {
      await expect(available(other)).toHaveCount(success ? 7 : 10);
      await expect(revealed(current)).toHaveCount(0);
    }
  });
});
