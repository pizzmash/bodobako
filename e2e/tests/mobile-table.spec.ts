import { expect, test, type Page } from "@playwright/test";
import { startMatch } from "../fixtures/room";

const phone = { hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } };
test.use({ ...phone, contextOptions: { reducedMotion: "reduce" } });

const board = (page: Page) => page.locator("[data-game-board]");
const button = (page: Page, name: string) => board(page).getByRole("button", { name, exact: true });
const gameTab = (page: Page) => page.getByRole("button", { name: "ゲーム", exact: true });

async function chooseTopic(seats: Page[], topic: string) {
  for (const seat of seats) await expect(board(seat).getByText(/お題を選んで/)).toBeVisible();
  const [first, second] = seats;
  const selector = await button(first, topic).isVisible() ? first : second;
  await button(selector, topic).tap();
}

test("あいうえバトルは横持ちにしても入力を維持し、2席ともゲーム内で終局・再戦できる", async ({ page, browser }) => {
  const other = await browser.newPage({ ...phone, viewport: { width: 390, height: 844 } });
  const seats = [page, other];
  try {
    await startMatch(seats, "あいうえバトル", ["あおい", "かえで"]);
    await chooseTopic(seats, "食べ物");
    await button(page, "あ").tap();
    await page.setViewportSize({ width: 667, height: 375 });
    await expect(board(page).getByText("1 / 7 文字")).toBeVisible();
    await button(page, "い").tap();
    await button(page, "削除").tap();
    await page.setViewportSize(phone.viewport);
    await button(page, "あ").tap();
    await button(page, "確認").tap();
    const confirm = page.getByRole("dialog", { name: "この回答でよろしいですか？" });
    await expect(confirm).toContainText("ああ×××××");
    await confirm.getByRole("button", { name: "戻る" }).tap();
    await button(page, "確認").tap();
    await button(page, "決定").tap();
    await expect(board(page).getByText(/他のプレイヤーを待っています/)).toBeVisible();
    await button(other, "あ").tap();
    await button(other, "あ").tap();
    await button(other, "確認").tap();
    await button(other, "決定").tap();
    for (const seat of seats) {
      const answers = board(seat).getByRole("region", { name: "みんなの回答" });
      await expect(answers.getByRole("group", { name: "あなたの回答" })).toContainText("ああ×××××");
      await expect(answers.getByRole("group", { name: /^(あおい|かえで)の回答$/ })).toContainText("???????");
    }
    const attacker = await button(page, "あ").isEnabled() ? page : other;
    await button(attacker, "あ").tap();
    for (const seat of seats) {
      const answers = board(seat).getByRole("region", { name: "みんなの回答" });
      await expect(answers).not.toContainText("?");
      await expect(answers.getByText("1位", { exact: true })).toBeVisible();
      await expect(answers.getByText("脱落")).toHaveCount(0);
      await expect(button(seat, "ロビーに戻る")).toBeInViewport({ ratio: .99 });
      await expect(gameTab(seat)).toHaveAttribute("aria-pressed", "true");
    }
    await page.setViewportSize({ width: 568, height: 320 });
    await expect(button(page, "再戦する")).toBeInViewport({ ratio: .99 });
    await button(other, "再戦を希望する").tap();
    await button(page, "再戦する").tap();
    const ready = page.getByRole("dialog", { name: "再戦希望者 (2人)" });
    await ready.getByRole("button", { name: "このメンバーで再戦" }).tap();
    for (const seat of seats) {
      await expect(board(seat).getByText(/お題を選んで/)).toBeVisible();
    }
  } finally {
    await other.close();
  }
});

test("あいうえバトルは回答の確認中に相手が退出しても、対戦画面からロビーに戻れる", async ({ page, browser }) => {
  const other = await browser.newPage(phone);
  try {
    await startMatch([page, other], "あいうえバトル", ["あおい", "かえで"]);
    await chooseTopic([page, other], "動物");
    await button(page, "き").tap();
    await button(page, "り").tap();
    await button(page, "確認").tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    other.once("dialog", dialog => dialog.accept());
    await other.goBack();
    await expect(other).toHaveURL("/");
    await expect(button(page, "ロビーに戻る")).toBeInViewport({ ratio: .99 });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await button(page, "ロビーに戻る").tap();
    await expect(page).toHaveURL("/");
  } finally {
    await other.close();
  }
});

test("あいうえバトルの5人卓で回答を見たまま、命中・連続攻撃・手番交代を確認できる", async ({ page }) => {
  await page.goto("/__dev/games/aiuebattle/battle?board=1");
  const answers = board(page).getByRole("region", { name: "みんなの回答" });
  const rows = answers.getByRole("group");
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText("きりん××××");
  for (let i = 1; i < 5; i++) await expect(rows.nth(i)).toContainText("???????");
  await button(page, "か").tap();
  await expect(rows.nth(1)).toContainText("??か????");
  await expect(rows.last()).toContainText("か??????");
  await expect(button(page, "か")).toBeDisabled();
  await expect(board(page).getByRole("status")).toContainText("もう一度攻撃！");
  await button(page, "ー").scrollIntoViewIfNeeded();
  await expect(answers).toBeInViewport({ ratio: .99 });
  await button(page, "ー").tap();
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(button(page, "あ")).toBeDisabled();
  await expect(gameTab(page)).toHaveAttribute("aria-pressed", "true");
});

for (const [name, rules] of [["ナナ", "ナナの遊び方"], ["コヨーテ", "遊び方"]]) {
  test(`${name}は遊び方を開いたまま対戦が終わっても、そのままロビーへ戻れる`, async ({ page, browser }) => {
    const other = await browser.newPage(phone);
    try {
      await startMatch([page, other], name, ["あおい", "かえで"]);
      await button(page, rules).tap();
      await expect(page.getByRole("dialog")).toBeVisible();
      other.once("dialog", dialog => dialog.accept());
      await other.goBack();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(button(page, "ロビーに戻る")).toBeInViewport({ ratio: .99 });
      await button(page, "ロビーに戻る").tap();
      await expect(page).toHaveURL("/");
    } finally {
      await other.close();
    }
  });
}

test("ナナの5人卓で相手の最小と自分の最大をめくり、手番を渡せる", async ({ page }) => {
  await page.goto("/__dev/games/nana/full?board=1");
  const rivals = board(page).getByRole("region", { name: "相手の手札" });
  const minimum = rivals.getByRole("button", { name: /の最小をめくる/ });
  await expect(minimum).toHaveCount(4);
  await expect(minimum.last()).toBeInViewport({ ratio: .99 });
  const maximum = board(page).getByRole("button", { name: /自分の最大/ });
  await expect(maximum).toBeInViewport({ ratio: .99 });
  await minimum.first().tap();
  await page.setViewportSize({ width: 568, height: 320 });
  const flips = board(page).getByRole("group", { name: "今ターンのカード" });
  await expect(flips).toContainText("2");
  await expect(maximum).toBeInViewport({ ratio: .99 });
  await maximum.tap();
  await expect(flips).toContainText("10");
  await button(page, "確認してターン終了").tap();
  await expect(minimum.first()).toBeDisabled();
  await expect(board(page).getByText("選択中", { exact: true })).toBeVisible();
  await expect(gameTab(page)).toHaveAttribute("aria-pressed", "true");
});

test("チャオチャオは橋と4人の状況を見て宣言し、相手視点でウソを指摘できる", async ({ page }) => {
  await page.goto("/__dev/games/ciao-ciao/full?board=1");
  const standings = board(page).getByRole("region", { name: "橋の位置と得点" });
  await expect(standings.getByRole("columnheader")).toHaveText(["プレイヤー", "位置", "予備", "ゴール", "得点"]);
  await expect(standings.getByRole("rowheader")).toHaveCount(4);
  await expect(standings.getByRole("cell", { name: "6", exact: true })).toHaveCount(4);
  const bridge = board(page).getByRole("group", { name: "橋", exact: true });
  await expect(bridge.getByRole("group", { name: "START" }).getByRole("img")).toHaveCount(4);
  await expect(bridge.getByRole("group", { name: /^[1-9]$/ })).toHaveText(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  await page.setViewportSize({ width: 520, height: 320 });
  await expect(bridge.getByRole("group", { name: "GOAL" })).toBeInViewport({ ratio: .99 });
  await button(page, "サイコロを振る").tap();
  await expect(board(page).getByText(/必ずウソ/)).toBeVisible();
  await expect(bridge).toBeInViewport({ ratio: .99 });
  await expect(standings).toBeInViewport({ ratio: .99 });
  await expect(button(page, "4")).toBeInViewport({ ratio: .99 });
  await page.setViewportSize(phone.viewport);
  await button(page, "4").tap();
  await expect(button(page, "「4」と宣言する")).toBeInViewport({ ratio: .99 });
  await button(page, "「4」と宣言する").tap();
  await expect(board(page).getByRole("group", { name: "4 移動先" })).toBeInViewport({ ratio: .99 });
  await page.goto("/__dev/games/ciao-ciao/challenge?board=1");
  await expect(board(page).getByText(/あなたの出目/)).toHaveCount(0);
  await page.setViewportSize({ width: 520, height: 320 });
  const caption = board(page).locator(".ciao-challenge p").first();
  await expect(caption).toContainText(/とても長い.*の宣言/);
  await expect.poll(() => caption.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await expect(button(page, "信じる")).toBeInViewport({ ratio: .99 });
  await button(page, "ウソだ！").tap();
  await expect(page.getByRole("dialog", { name: "宣言の結果" })).toContainText("ウソだった！");
});

test("コヨーテの10人卓で宣言者と次の人の名前が長くても数字と相手の札が隠れない", async ({ page }) => {
  await page.setViewportSize({ width: 520, height: 320 });
  await page.goto("/__dev/games/coyote/bid?board=1");
  const status = board(page).locator(".cy-current-status");
  await expect(status).toContainText(/とても長い.*の宣言123次に手番.*の番/);
  await expect(status.getByText("123", { exact: true })).toBeInViewport({ ratio: .99 });
  await expect.poll(() => status.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  const cards = board(page).getByRole("button", { name: /のカードの説明$/ });
  await expect(cards).toHaveCount(9);
  await expect(cards.last()).toBeInViewport({ ratio: .99 });
  await expect(cards.last().locator(".cy-card-name")).toBeInViewport({ ratio: .99 });
});

test("コヨーテは横持ちのまま相手のカードと宣言ボタンが見える", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto("/__dev/games/coyote/initial?board=1");
  await expect(button(page, "かえでのカードの説明")).toBeInViewport({ ratio: .99 });
  await button(page, "+5").tap();
  await expect(button(page, "6を宣言")).toBeInViewport({ ratio: .99 });
  await button(page, "6を宣言").tap();
  await expect(board(page).getByText("かえでが考え中")).toBeVisible();
  await expect(gameTab(page)).toHaveAttribute("aria-pressed", "true");
});

test("ブラフィットの6人卓で最後の手札を選んで伏せる", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/__dev/games/bluffit/full?board=1");
  await expect(board(page).getByRole("button", { name: /選択中/ })).toHaveCount(6);
  const card = button(page, "指し値 10 を選ぶ");
  await expect(card).toBeInViewport({ ratio: .99 });
  await card.tap();
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "10 を伏せる")).toBeInViewport({ ratio: .99 });
  await button(page, "10 を伏せる").tap();
  await expect(board(page).getByText(/あなたの指し値/)).toContainText("10");
});

test("コヨーテの10人卓は縦横どちらでも自分の宣言中に9人のカードが見える", async ({ page }) => {
  await page.goto("/__dev/games/coyote/full?board=1&viewer=c");
  const cards = board(page).getByRole("button", { name: /のカードの説明$/ });
  await expect(cards).toHaveCount(9);
  for (const [width, height] of [[320, 568], [844, 390], [390, 844], [568, 320]]) {
    await page.setViewportSize({ width, height });
    await expect(cards.first()).toBeInViewport({ ratio: .99 });
    await expect(cards.last()).toBeInViewport({ ratio: .99 });
    await expect(button(page, "1を宣言")).toBeInViewport({ ratio: .99 });
    const shortest = await cards.evaluateAll(els => Math.min(...els.map(el => el.getBoundingClientRect().height)));
    expect(shortest).toBeGreaterThanOrEqual(44);
    expect((await button(page, "+10").boundingBox())?.width).toBeGreaterThanOrEqual(44);
  }
  await cards.last().tap({ position: { x: 16, y: 8 } });
  await expect(page.getByRole("dialog", { name: /遊び方/ })).toBeVisible();
});
