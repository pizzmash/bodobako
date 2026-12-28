import { expect, type Page } from "@playwright/test";
import { controlConnection, networkTest as test } from "../fixtures/network";
import { createRoom, joinRoom, setupPlayer } from "../fixtures/room";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const wire = (page: Page, name: string, position: number) => button(page, `${name}の導線 ${position}番`);
const deal = (page: Page) => button(page, "設定を確定して配る");
const cut = (page: Page) => button(page, "切断する");
const results = (page: Page) => button(page, "結果を見る");
const privateHand = (page: Page) => page.getByRole("region", { name: "自分の陣営と未切断の導線" });

test("タイムボムの設定・選び直し・切断中の復帰・決着・再戦を3席で同期する", async ({ network }) => {
  test.setTimeout(90_000);
  const names = ["あおい", "かえで", "すみれ"];
  const pages = await Promise.all(["host", "second", "third"].map(network.seat));
  const connections = await Promise.all(pages.map(controlConnection));
  const [host, ...guests] = pages;
  await guests[0].setViewportSize({ width: 390, height: 844 });
  await guests[1].setViewportSize({ width: 320, height: 568 });
  await Promise.all(pages.map((p, i) => setupPlayer(p, names[i])));
  const code = await createRoom(host, "タイムボム");
  await expect(host.getByRole("dialog").locator('img[src="/lobby/time-bomb.webp"]')).toBeVisible();
  await joinRoom(guests[0], code);
  await expect(button(host, "ゲーム開始")).toBeDisabled();
  await joinRoom(guests[1], code);
  await button(host, "ゲーム開始").click();
  const spy = host.getByRole("checkbox", { name: "スパイを加える" });
  await expect(spy).not.toBeChecked();
  for (const guest of guests) {
    await expect(guest.getByText(/がルールを設定中です/)).toBeVisible();
    await expect(deal(guest)).toHaveCount(0);
    await expect(guest.getByRole("checkbox", { name: "スパイを加える" })).toHaveCount(0);
  }
  await spy.check();
  await expect(host.locator(".tb-deck")).toContainText("2枚余り");
  await deal(host).click();
  for (const [i, page] of pages.entries()) {
    await expect(page.locator(".tb-mode")).toHaveText("スパイ札あり");
    await expect(page.locator(".tb-back")).toHaveCount(15);
    await expect(wire(page, names[i], 1)).toBeDisabled();
    await expect(page.locator(".tb-seat .tb-role")).toHaveCount(0);
    await expect(privateHand(page).locator(".tb-role")).toHaveCount(1);
    await expect(privateHand(page).locator(".tb-counts b")).toHaveCount(3);
    await expect(deal(page)).toHaveCount(0);
  }
  // 初手で終了しないように、各席の本人画面からBOOMの有無だけを調べる。
  const cutter = names.indexOf(await host.locator(".tb-seat[data-current=true] .tb-name").innerText());
  const safe = await Promise.all(pages.map(p => privateHand(p).locator('[data-wire="boom"] b').innerText()));
  const target = safe.findIndex((count, i) => i !== cutter && count === "0");
  const other = pages.find((_, i) => i !== cutter && i !== target)!;
  const actor = pages[cutter];
  const owner = pages[target];
  await expect(cut(actor)).toBeDisabled();
  await expect(other.locator(".tb-back:enabled")).toHaveCount(0);
  await wire(actor, names[target], 1).click();
  await button(actor, "選択を取り消す").click();
  await expect(cut(actor)).toBeDisabled();
  await wire(actor, names[target], 3).click();
  await wire(actor, names[target], 2).click();
  await expect(wire(actor, names[target], 3)).toHaveAttribute("aria-pressed", "false");
  await expect(owner.locator(".tb-front")).toHaveCount(0);
  await connections[target].disconnect();
  await expect(owner.getByText("再接続中です")).toBeVisible();
  await cut(actor).click();
  await expect(other.locator(".tb-front")).toHaveCount(1);
  connections[target].restore();
  await expect(cut(owner)).toBeDisabled();
  await other.evaluate(code => localStorage.removeItem("game-logs-" + code), code);
  await other.reload();
  for (const p of pages) {
    await expect(p.locator(".tb-seat[data-current=true]")).toContainText(names[target]);
    await expect(p.locator(".tb-front")).toHaveAttribute("aria-label", new RegExp(names[target] + "の導線 2番・"));
    await expect(p.locator(".game-log-entry")).toHaveCount(1);
    await expect(p.locator(".tb-seat .tb-role")).toHaveCount(0);
  }
  await button(owner, "自分の陣営と導線を隠す").click();
  await expect(privateHand(owner).locator(".tb-counts")).toHaveCount(0);
  await button(owner, "自分の陣営と導線を確認").click();
  const remaining = await privateHand(owner).locator(".tb-counts b").allTextContents();
  expect(remaining.reduce((sum, n) => sum + Number(n), 0)).toBe(4);

  // ランダムな配札でも最大12手。公開されている手番と、画面で選べる札だけを使う。
  for (let turn = 2; turn <= 12; turn++) {
    const current = await host.locator(".tb-seat[data-current=true] .tb-name").innerText();
    const player = pages[names.indexOf(current)];
    await player.locator(".tb-back:enabled").first().click();
    await cut(player).click();
    await Promise.all(pages.map(p => expect(p.locator(".game-log-entry")).toHaveCount(turn)));
    await expect(host.locator(".tb-seat[data-current=true], .tb-finale")).toHaveCount(1);
    if (await host.locator(".tb-finale").count()) break;
  }
  for (const p of pages) {
    await expect(p.locator(".tb-front[data-final]")).toBeInViewport({ ratio: .99 });
    await expect(p.locator(".tb-back:enabled, .tb-seat .tb-role, .tb-result")).toHaveCount(0);
    await expect(cut(p)).toHaveCount(0);
    await results(p).click();
    await expect(p.locator(".tb-standings li")).toHaveCount(3);
    await expect(p.locator(".tb-standings .tb-role")).toHaveCount(3);
    await expect(p.locator(".tb-summary h2")).toHaveText(/の勝利|全員敗北/);
  }
  const finalHeading = await host.locator(".tb-summary h2").innerText();
  await host.reload();
  await expect(host.locator(".tb-summary h2")).toHaveText(finalHeading);
  await button(host, "最後の盤面").click();
  await expect(host.locator(".tb-back:enabled")).toHaveCount(0);
  await expect(host.locator(".tb-seat .tb-role")).toHaveCount(3);
  await expect(host.locator(".tb-back").first()).toBeVisible();
  await button(host, "結果に戻る").click();
  for (const guest of guests) await button(guest, "再戦を希望する").click();
  await button(host, "再戦する").click();
  await button(host, "このメンバーで再戦").click();
  await expect(spy).not.toBeChecked();
  await deal(host).click();
  for (const p of pages) {
    await expect(p.locator(".tb-mode")).toHaveText("スパイ札なし");
    await expect(p.locator(".tb-back")).toHaveCount(15);
    await expect(p.locator(".game-log-entry")).toHaveCount(0);
    await expect(p.locator(".tb-seat .tb-role")).toHaveCount(0);
  }
});

test("同名の相手を席番号で選び分け、履歴を開いたまま途中終了しても陣営を伏せる", async ({ network }) => {
  const pages = await Promise.all(["host", "second", "third"].map(network.seat));
  const [host, ...guests] = pages;
  await Promise.all(pages.map(p => setupPlayer(p, "さくら")));
  const code = await createRoom(host, "タイムボム");
  for (const guest of guests) await joinRoom(guest, code);
  await button(host, "ゲーム開始").click();
  await deal(host).press("Enter");
  const seats = await Promise.all(pages.map(p => p.locator(".tb-seat[data-own=true] .tb-number").innerText()));
  const actor = pages[seats.indexOf("1")];
  const second = pages[seats.indexOf("2")];
  const target = await privateHand(second).locator('[data-wire="boom"] b').innerText() === "0" ? "2" : "3";
  for (const seat of [target === "2" ? "3" : "2", target]) {
    await wire(actor, `${seat}番席 さくら`, 1).press("Space");
    await expect(actor.locator(".tb-action")).toContainText(`${seat}番席 さくら`);
  }
  await cut(actor).press("Enter");
  for (const guest of guests) {
    await button(guest, "切断履歴").press("Enter");
    const entry = guest.getByRole("dialog").getByRole("listitem");
    await expect(entry).toContainText("1番席 さくら");
    await expect(entry).toContainText(`${target}番席 さくら`);
  }
  host.once("dialog", dialog => dialog.accept());
  await host.goBack();
  for (const guest of guests) {
    await expect(guest.locator(".tb-result")).toContainText("退出したため");
    await expect(guest.getByRole("dialog")).toHaveCount(0);
    await expect(guest.locator(".tb-role, .tb-standings")).toHaveCount(0);
  }
});

test.describe("タイムボムの固定局面", () => {
  test.use({ hasTouch: true, isMobile: true, contextOptions: { reducedMotion: "reduce" } });

  test("8人卓の端の導線を選び、画面回転と履歴・遊び方を挟んでも確定まで変更できる", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/__dev/games/time-bomb/full?board=1");
    await deal(page).tap();
    const card = wire(page, "ひなた", 5);
    await card.tap();
    for (const [width, height] of [[320, 568], [639, 844], [640, 844], [844, 390], [568, 320], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect(card).toHaveAttribute("aria-pressed", "true");
      await expect(cut(page)).toBeInViewport({ ratio: .99 });
      await expect.poll(() => page.locator(".tb-scroll").evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
      await expect.poll(async () => (await card.boundingBox())?.width).toBeGreaterThanOrEqual(44);
    }
    await button(page, "切断履歴").tap();
    await expect(page.getByRole("dialog")).toContainText("まだ導線は切られていません");
    await page.keyboard.press("Escape");
    await button(page, "遊び方").tap();
    await expect(page.getByRole("dialog")).toContainText("合計8枚");
    await button(page, "閉じる").tap();
    await expect(card).toHaveAttribute("aria-pressed", "true");
    await wire(page, "とても長い参加者名のプレイヤーです二十字", 1).tap();
    await expect(card).toHaveAttribute("aria-pressed", "false");
    await cut(page).tap();
    await expect(page.locator(".game-log-entry")).toHaveCount(1);
  });

  test("ラウンドをまたいでも係と解除数、4手分の履歴が残る", async ({ page }) => {
    await page.goto("/__dev/games/time-bomb/round?board=1");
    const silent = page.getByRole("img", { name: "かえでの導線 3番・し〜ん…" });
    await expect(silent).toBeVisible();
    await expect(silent).toHaveCSS("border-top-style", "solid");
    await expect(silent).toHaveText("3し〜ん…");
    await wire(page, "なつ", 1).tap();
    await cut(page).tap();
    await expect(page.locator(".tb-progress")).toContainText("ラウンド2 / 4切断0 / 4解除2 / 4");
    await expect(page.locator(".tb-latest")).toContainText("配り直し");
    await expect(page.locator(".tb-back")).toHaveCount(16);
    await expect(page.locator(".tb-seat[data-current=true]")).toContainText("なつ");
    await expect(page.locator(".tb-chips [data-blue=true]")).toHaveCount(2);
    await button(page, "切断履歴").tap();
    await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(4);
    await expect(page.getByRole("dialog")).toContainText("第1ラウンド・4手目");
  });

  for (const [target, position, wireKind, blue, reason, outcome] of [
    ["あおい", 2, "解除", 4, "完全解除", "時空警察の勝利"],
    ["すみれ", 2, "BOOM", 3, "爆発", "ボマー団の勝利"],
    ["すみれ", 1, "し〜ん…", 3, "時間切れ", "スパイの勝利"],
  ] as const) {
    test(`残り0枚の係が最後の導線を切ると${reason}で${outcome}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/__dev/games/time-bomb/finish?board=1");
      await expect(page.locator(".tb-seat[data-current=true]")).toContainText("残り0枚");
      await wire(page, target, position).tap();
      await cut(page).tap();
      const finalCard = page.locator(".tb-front[data-final]");
      await expect(finalCard).toHaveAttribute("aria-label", `${target}の導線 ${position}番・${wireKind}`);
      await expect(finalCard).toHaveCSS("border-top-style", "solid");
      await expect(finalCard).toBeInViewport({ ratio: .99 });
      await expect(page.locator(".tb-chips [data-blue=true]")).toHaveCount(blue);
      await expect(page.locator(".tb-finale")).toContainText(reason);
      await expect(page.locator(".tb-finale")).toContainText(`解除 ${blue} / 4`);
      await expect(page.locator(".tb-result, .tb-seat .tb-role, .tb-card:enabled")).toHaveCount(0);
      await expect(results(page)).toBeInViewport();
      await results(page).tap();
      await expect(page.locator(".tb-reason")).toContainText(reason);
      await expect(page.locator(".tb-summary h2")).toHaveText(outcome);
      await expect(page.locator(".tb-standings li").first()).toContainText("勝者");
      await expect(button(page, "再戦を希望する")).toBeInViewport();
    });
  }

  test("別の席を見ていても最後の導線までスクロールし、自分で結果を開くまで盤面に留まる", async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto("/__dev/games/time-bomb/finish?board=1");
    const selected = wire(page, "あおい", 2);
    await selected.tap();
    await page.locator(".tb-scroll").evaluate(panel => { panel.scrollTop = panel.scrollHeight; });
    await expect(selected).not.toBeInViewport();
    await cut(page).tap();
    await expect(page.getByRole("img", { name: "あおいの導線 2番・解除" })).toBeInViewport({ ratio: .99 });
    await expect(results(page)).toBeInViewport({ ratio: .99 });
    await button(page, "切断履歴").tap();
    await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(16);
    await button(page, "閉じる").tap();
    await expect(page.locator(".tb-result")).toHaveCount(0);
    await results(page).tap();
    await expect(page.locator(".tb-summary h2")).toHaveText("時空警察の勝利");
  });

  test("ボマー団不在で爆発した場合は全員敗北を明記する", async ({ page }) => {
    await page.goto("/__dev/games/time-bomb/absent?board=1");
    await wire(page, "かえで", 1).tap();
    await cut(page).tap();
    await expect(page.locator(".tb-front[data-final]")).toContainText("BOOM");
    await results(page).tap();
    await expect(page.locator(".tb-summary h2")).toHaveText("全員敗北");
    await expect(page.locator(".tb-summary")).toContainText("ボマー団");
    await expect(page.locator(".tb-standings li[data-winner=true]")).toHaveCount(0);
    await expect(page.locator(".tb-standings li[data-winner=false]")).toHaveCount(4);
  });
});
