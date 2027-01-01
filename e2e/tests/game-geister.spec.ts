import { expect, test, type Page } from "@playwright/test";
import { createRoom, pairTest, setupPlayer } from "../fixtures/room";

const duel = pairTest("ガイスター");
const cell = (page: Page, pos: number) => page.locator(`.gei-cell[data-pos="${pos}"]`);
const confirm = (page: Page) => page.getByRole("button", { name: "配置を確定" });
const myTurn = (page: Page) => page.getByRole("heading", { name: "あなたの番" });
const hidden = (page: Page) => page.getByRole("button", { name: /相手のおばけ/ });

async function move(page: Page, from: number, to: number) {
  await expect(myTurn(page)).toBeVisible();
  await cell(page, from).click();
  await expect(cell(page, to)).toHaveAccessibleName(/移動先/);
  await cell(page, to).click();
}

duel("両席の秘密配置、捕獲後の復帰、角からの脱出と再戦", async ({ pair }) => {
  const { pageA, pageB } = pair;
  await pageB.setViewportSize({ width: 390, height: 844 });
  for (const page of [pageA, pageB]) {
    await expect(hidden(page)).toHaveCount(8);
    await expect(page.getByRole("button", { name: /自分の青/ })).toHaveCount(4);
    await expect(page.getByRole("button", { name: /自分の赤/ })).toHaveCount(4);
    await expect(page.getByRole("button", { name: /相手の青|相手の赤/ })).toHaveCount(0);
  }
  const [a, b] = await cell(pageA, 25).isEnabled() ? [pageA, pageB] : [pageB, pageA];
  if ((await cell(a, 25).getAttribute("aria-label"))?.includes("赤")) {
    await cell(a, 25).click();
    await a.getByRole("button", { name: /自分の青/ }).first().click();
  }
  await expect(cell(a, 25)).toHaveAccessibleName(/自分の青/);
  await confirm(a).click();
  await expect(a.getByText("相手の配置待ち")).toBeVisible();
  await a.reload();
  await expect(a.getByText("相手の配置待ち")).toBeVisible();
  await expect(cell(a, 25)).toHaveAccessibleName(/自分の青/);
  await expect(confirm(a)).toHaveCount(0);
  await expect(hidden(a)).toHaveCount(8);
  await expect(cell(b, 25)).toHaveAccessibleName(/相手のおばけ/);
  await confirm(b).click();
  await move(a, 25, 19);
  await move(b, 7, 13);
  await move(a, 19, 13);
  await expect(cell(a, 13).locator(".gei-reveal")).toBeVisible();
  await expect(a.locator(".gei-count").last().locator("svg")).toHaveCount(1);
  await expect(myTurn(b)).toBeVisible();
  await a.reload();
  await expect(hidden(a)).toHaveCount(7);
  await expect(a.locator(".gei-reveal")).toHaveCount(0);
  await expect(a.locator(".gei-count").last().locator("svg")).toHaveCount(1);
  await expect(cell(a, 13)).toHaveAccessibleName(/自分の青/);
  await expect(cell(b, 13)).toHaveAccessibleName(/相手のおばけ/);
  await expect(a.locator(".gei-head")).toContainText(/青を捕まえました|赤を捕まえました/);
  await move(b, 10, 11);
  await expect(myTurn(a)).toBeVisible();
  await expect(a.locator(".gei-head")).toContainText(/あなたが(青|赤)を捕まえました/);
  await move(a, 13, 12);
  await move(b, 11, 10);
  await move(a, 12, 6);
  await move(b, 10, 11);
  await move(a, 6, 0);
  await expect(myTurn(b)).toBeVisible();
  await expect(a.getByRole("button", { name: "脱出する" })).toHaveCount(0);
  await move(b, 11, 10);
  await expect(myTurn(a)).toBeVisible();
  await cell(a, 0).click();
  await a.getByRole("button", { name: "脱出する" }).click();
  await expect(a.getByText("あなたの勝ちです！")).toBeVisible();
  await expect(b.getByText("青のおばけが脱出しました")).toBeVisible();
  await expect(b.getByRole("button", { name: "結果に戻る" })).toHaveCount(0);
  await b.getByRole("button", { name: "最終盤面を見る" }).click();
  await expect(b.locator(".gei-count").first().locator("svg")).toHaveCount(1);
  await expect(hidden(b)).toHaveCount(0);
  await expect(b.getByRole("button", { name: /相手の青|相手の赤/ })).toHaveCount(7);
  await b.getByRole("button", { name: "結果に戻る" }).click();
  await pageB.getByRole("button", { name: "再戦を希望する" }).click();
  await pageA.getByRole("button", { name: "再戦する" }).click();
  await expect(pageA.getByRole("dialog")).toContainText("再戦希望者 (2人)");
  await pageA.getByRole("button", { name: "このメンバーで再戦" }).click();
  for (const page of [a, b]) {
    await expect(confirm(page)).toBeVisible();
    await expect(hidden(page)).toHaveCount(8);
  }
});

test("CPU戦で自動応手と復帰後の棋譜、端末と手動設定によるテーマ変更を確認する", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ colorScheme: "dark" });
  await setupPlayer(page, "あおい");
  await createRoom(page, "ガイスター");
  await page.getByRole("button", { name: "CPUを追加" }).click();
  await page.getByRole("button", { name: "ゲーム開始" }).click();
  await expect(confirm(page)).toBeInViewport({ ratio: 1 });
  // 盤上も残数欄も、青・赤・白で記号を足さず同じ形を使う。
  const shapes = await page.locator(".gei-spirit").evaluateAll(pieces => pieces.map(piece =>
    Array.from(piece.children, child => child.tagName).join(",")
  ));
  expect(new Set(shapes).size).toBe(1);
  await expect(page.locator(".gei-table")).toHaveCSS("background-color", "rgb(16, 21, 22)");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator(".gei-table")).toHaveCSS("background-color", "rgb(245, 246, 246)");
  await page.getByRole("button", { name: /^表示テーマを変更/ }).click();
  await page.getByRole("group", { name: "表示テーマ" }).getByRole("button", { name: /^ダーク/ }).click();
  await expect(page.locator(".gei-table")).toHaveCSS("background-color", "rgb(16, 21, 22)");
  await page.getByRole("button", { name: "遊び方" }).click();
  await expect(page.getByRole("dialog")).toContainText("勝つ方法は3つ");
  await expect(page.getByRole("dialog")).not.toContainText(/丸|ひし形|菱形/);
  await page.keyboard.press("Escape");
  await confirm(page).click();
  await expect(myTurn(page)).toBeVisible();
  const cpuFirst = (await page.locator(".gei-count").first().textContent())?.includes("先手");
  const response = cpuFirst ? "3手目　相手" : "2手目　相手";
  await page.locator(".gei-cell:enabled").first().click();
  await page.getByRole("button", { name: /移動先/ }).first().click();
  await expect(page.locator(".gei-actions")).toContainText(response);
  await page.reload();
  await expect(myTurn(page)).toBeVisible();
  await expect(page.locator(".gei-actions")).toContainText(response);
  await expect(page.locator(".gei-table")).toHaveCSS("background-color", "rgb(16, 21, 22)");
  await expect(hidden(page)).toHaveCount(8);
});

test("狭幅、横持ち、サイドバー境界で選択を維持して配置を入れ替える", async ({ page }) => {
  await page.goto("/__dev/games/geister/full?board=1");
  const blue = page.getByRole("button", { name: /自分の青/ }).first();
  const pos = Number(await blue.getAttribute("data-pos"));
  await blue.press("Enter");
  for (const [width, height] of [[320, 568], [520, 320], [568, 320], [844, 390], [639, 844], [640, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await expect(cell(page, pos)).toHaveAttribute("aria-pressed", "true");
    await expect(confirm(page)).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.locator(".gei-cell").first().evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(44);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole("button", { name: /自分の赤/ }).first().click();
  await expect(cell(page, pos)).toHaveAccessibleName(/自分の赤/);
});

test("横持ちで出口の青を選んでも盤全体と脱出ボタンが収まる", async ({ page }) => {
  await page.setViewportSize({ width: 520, height: 320 });
  await page.goto("/__dev/games/geister/escape?board=1");
  await cell(page, 0).press("Enter");
  const escape = page.getByRole("button", { name: "脱出する" });
  await expect(escape).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".gei-board")).toBeInViewport({ ratio: 1 });
  await expect(cell(page, 1)).toHaveAccessibleName(/相手のおばけ.*移動先/);
  await expect(cell(page, 6)).toHaveAccessibleName(/空き.*移動先/);
  await escape.press("Enter");
  await expect(page.getByText("あなたの勝ちです！")).toBeVisible();
});

test("捕獲した赤がその場で消え、右下に青、赤の順で残る。動きの軽減時は即時反映", async ({ page }) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/__dev/games/geister/escape?board=1");
    const tray = page.getByRole("group", { name: "あなたが捕まえた駒" });
    await expect(tray).toHaveText("青");
    await move(page, 0, 1);
    await expect(tray).toHaveText("青赤");
    if (reducedMotion === "no-preference") {
      await expect(cell(page, 1).locator(".gei-reveal")).toBeVisible();
      await expect(tray.locator(".gei-add")).toHaveCount(1);
    } else {
      await expect(tray.locator(".gei-add")).toHaveCount(0);
    }
    await expect(page.locator(".gei-reveal")).toHaveCount(0);
    await expect(tray.locator("svg")).toHaveCount(2);
  }
});
