import { expect, type Page } from "@playwright/test";
import { pairTest } from "../fixtures/room";
import { MENUS, type Card } from "../../packages/shared/src/games/sonic-restaurant/types";

const test = pairTest("音速飯点");
const hand = (page: Page) => page.locator(".sr-hand-scroll button.sr-hand-card");
const prompt = (page: Page) => page.getByText("カードを出してください");
const starters = new Set<string>(MENUS.map(([cards]) => cards[0]));

async function waitForHands(a: Page, b: Page) {
  for (const page of [a, b]) {
    await expect(page.getByText("自分の手札")).toBeVisible({ timeout: 15_000 });
    await expect(hand(page)).toHaveCount(30);
  }
}

// 全札を配り切るので、特定の具材は必ずどちらかが持っている。
async function holder(a: Page, b: Page, card: Card) {
  return await hand(a).getByText(card, { exact: true }).count() ? a : b;
}

async function play(page: Page, card?: Card) {
  const cards = hand(page);
  const values = await cards.locator("span").allTextContents();
  const index = values.findIndex(value => card ? value === card : starters.has(value));
  expect(index, card ?? "料理の最初に出せる具材").toBeGreaterThanOrEqual(0);
  const button = cards.nth(index);
  // 手札の左右に重なるスクロールボタンを避けてから実際に押す。
  await button.evaluate(el => el.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" }));
  await button.click();
  await expect(cards).toHaveCount(values.length - 1);
}

test.describe("音速飯点", () => {
  test("2人でゲームを開始するとカウントダウンが表示される", async ({ pair }) => {
    const { pageA, pageB } = pair;
    await Promise.all([pageA, pageB].map(page =>
      expect(page.locator(".sr-countdown-number")).toBeVisible({ timeout: 10_000 })));
  });

  test("カウントダウン後に手札エリアが表示される", async ({ pair }) => {
    const { pageA, pageB } = pair;
    await waitForHands(pageA, pageB);
    for (const page of [pageA, pageB]) await expect(page.locator(".sr-hand-scroll")).toBeVisible();
  });

  test("手札のカードをクリックして中央テーブルに出せる", async ({ pair }) => {
    const { pageA, pageB } = pair;
    await waitForHands(pageA, pageB);
    await play(pageA);
    await expect(prompt(pageA)).not.toBeVisible();
    await expect(prompt(pageB)).not.toBeVisible();
    await expect(hand(pageB)).toHaveCount(30);
  });

  test("お品書きサイドバーにメニュー一覧が表示される", async ({ pair }) => {
    const { pageA, pageB } = pair;
    await waitForHands(pageA, pageB);
    await expect(pageA.getByText("お品書き")).toBeVisible();
    for (const name of ["ラーメン", "チャーハン", "シューマイ"]) {
      await expect(pageA.getByText(name, { exact: true })).toBeVisible();
    }
    await expect(pageA.getByText("製作可能").first()).toBeVisible();
  });

  test("非ターン制で相手が出した具材を取り消せる", async ({ pair }) => {
    const { pageA, pageB } = pair;
    await waitForHands(pageA, pageB);
    const cancel = await holder(pageA, pageB, "とりけし");
    const first = cancel === pageA ? pageB : pageA;
    await play(first);
    await expect(prompt(cancel)).not.toBeVisible();
    await play(cancel, "とりけし");
    for (const page of [first, cancel]) {
      await expect(hand(page)).toHaveCount(29);
      await expect(page.getByText("とりけしを使いました")).toBeVisible();
    }
  });

  test("ラーとメンを持つ席から順に出すと両者にラーメンの完成が表示される", async ({ pair }) => {
    const { pageA, pageB } = pair;
    await waitForHands(pageA, pageB);
    const first = await holder(pageA, pageB, "ラー");
    const second = await holder(pageA, pageB, "メン");
    await play(first, "ラー");
    await expect(prompt(second)).not.toBeVisible();
    await play(second, "メン");
    for (const page of [pageA, pageB]) {
      await expect(page.getByText("完成: ラーメン！", { exact: true })).toBeVisible();
    }
  });

  test("料理の途中で再読み込みしても続きのカードを出せる", async ({ pair }) => {
    const { pageA, pageB } = pair;
    await waitForHands(pageA, pageB);
    await expect(prompt(pageA)).toBeVisible();
    await play(await holder(pageA, pageB, "シュー"), "シュー");
    const second = await holder(pageA, pageB, "マイ");
    await expect(prompt(second)).not.toBeVisible();
    await second.reload();
    await expect(second.getByText("自分の手札")).toBeVisible();
    await expect(prompt(second)).not.toBeVisible();
    await play(second, "マイ");
    await expect(second.getByText("完成: シューマイ！", { exact: true })).toBeVisible();
  });

  test("カウントダウン中に注文テキストが表示される", async ({ pair }) => {
    const { pageA } = pair;
    await expect(pageA.locator(".sr-countdown-number")).toBeVisible({ timeout: 10_000 });
    await expect(pageA.locator(".sr-impact-text")).toBeVisible({ timeout: 10_000 });
  });
});
