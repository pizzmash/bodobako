import { expect, type Page } from "@playwright/test";
import { controlConnection, networkTest as test } from "../fixtures/network";
import { createRoom, joinRoom, setupPlayer } from "../fixtures/room";

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });

async function expectBoardBelowHeader(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const edge = document.querySelector("#root > header")!.getBoundingClientRect().bottom;
        const board = document.querySelector(".hp-board")!.getBoundingClientRect();
        const gaps = [Math.abs(board.top - edge)];
        if (
          innerWidth >= 640 &&
          !matchMedia("(orientation: landscape) and (max-width: 1023px) and (max-height: 540px)").matches
        ) {
          const sidebar = document.querySelector('aside[aria-label="プレイヤーとゲームログ"]');
          if (!sidebar) return Infinity;
          gaps.push(Math.abs(sidebar.getBoundingClientRect().top - edge));
        }
        return Math.max(...gaps);
      }),
    )
    .toBeLessThan(0.1);
}

test("ヘルパゴスで3日間の行動・秘密投票・救済待ち・全員敗北・再戦を同期する", async ({ network }) => {
  test.setTimeout(120_000);
  const pages = await Promise.all(["host", "guest", "third"].map(network.seat));
  const [host] = pages;
  const connection = await controlConnection(host);
  const sizes = [
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
    { width: 320, height: 720 },
  ];
  const names = ["船長", "ながいなまえの漂流者", "海辺の探検家"];
  const errors: string[] = [];
  for (const [i, page] of pages.entries()) {
    await page.setViewportSize(sizes[i]);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && msg.text().includes("same key")) errors.push(msg.text());
    });
  }
  await Promise.all(pages.map((page, i) => setupPlayer(page, names[i])));
  for (const query of ["無人島", "hellapagos"]) {
    await host.getByRole("searchbox").fill(query);
    await expect(host.getByLabel("ヘルパゴスのルームを作成")).toBeVisible();
  }
  const code = await createRoom(host, "ヘルパゴス");
  for (const [i, page] of pages.entries()) {
    if (i === 0) continue;
    await joinRoom(page, code);
    await expect(host.getByText(names[i], { exact: true })).toBeVisible();
  }
  await button(host, "ゲーム開始").click();
  await expect(host.locator("#root > header")).toContainText("ヘルパゴス");
  for (const p of pages) {
    await expect(p).toHaveTitle("ヘルパゴス｜ボド箱");
    await expect(p.locator(".hp-card")).toHaveCount(4);
    await expectBoardBelowHeader(p);
    await p.locator(".hp-card").first().click();
    await expect(p.locator(".hp-info p")).toBeVisible();
    await button(p, "閉じる").click();
  }
  await host.evaluate(() => {
    document.documentElement.style.fontSize = "18px";
  });
  await expectBoardBelowHeader(host);
  await host.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  await expectBoardBelowHeader(host);
  const guest = pages[1];
  await button(guest, "遊び方").click();
  await expect(guest.getByRole("dialog", { name: "ヘルパゴスの遊び方" })).toBeVisible();
  await guest.locator("dialog summary").click();
  await expect(guest.locator("dialog .hp-info")).toHaveCount(34);
  await guest.getByRole("searchbox", { name: "札名・効果を検索" }).fill("解毒");
  await expect(guest.locator("dialog")).toContainText("Anti-venom");
  await expect(guest.locator("dialog")).not.toContainText("宝くじの当選券");
  await button(guest, "閉じる").click();
  const offered = await host.locator(".hp-card strong").first().innerText();
  const payment = await guest.locator(".hp-card strong").first().innerText();
  await button(host, "譲渡・交換").click();
  await button(host, "交換を提案").click();
  await host.locator(".hp-crew button").filter({ hasText: "ながいなまえの漂流者" }).click();
  await host.locator(".hp-pick button").first().click();
  await button(host, "ながいなまえの漂流者に1枚で交換を提案").click();
  await guest.getByText("交換の提案が1件届いています").click();
  await expect(guest.locator(".hp-offer")).not.toContainText(offered);
  await button(guest, "返す札を選ぶ").click();
  await guest.locator(".hp-pick button").first().click();
  await button(guest, "船長と交換を確定").click();
  await expect(host.locator(".hp-card strong").last()).toHaveText(payment);
  await expect(guest.locator(".hp-card strong").last()).toHaveText(offered);
  await expect(pages[2].locator(".hp-trade")).not.toContainText("1");
  await connection.disconnect();
  await expect(host.getByText(/再接続中です/)).toBeVisible();
  await expect(host.locator(".hp-card")).toHaveCount(0);
  connection.restore();
  await expect(host.locator(".hp-card strong").last()).toHaveText(payment);
  async function turn(selector: string) {
    const page = await Promise.any(
      pages.map(async (p) => {
        await p.locator(selector).first().waitFor({ timeout: 6000 });
        return p;
      }),
    );
    return page;
  }
  async function advance(label: string) {
    const p = await turn(`.hp-phase button:has-text("${label}")`);
    await button(p, label).click();
    await expect(button(p, label)).toHaveCount(0);
  }
  async function day(n: number) {
    await advance("天候をめくる");
    for (let i = 0; i < n; i++) {
      const p = await turn(".hp-action.hp-chop:enabled");
      await p.locator(".hp-action.hp-chop").click();
      await button(p, "+3").click();
      await expect(p.getByRole("dialog")).toContainText("3/6（50%）");
      await button(p, "+0").click();
      await button(p, "追加0本で伐採する").click();
      await button(p, "手番を終える").click();
      await expect(button(p, "手番を終える")).toHaveCount(0);
    }
    await advance("配給を始める");
  }
  await day(3);
  await advance("翌朝へ進む");
  await day(3);
  await advance("投票を始める");
  for (const [i, p] of pages.entries()) {
    await expect(p.locator(".hp-voters .hp-face svg")).toHaveCount(3);
    await button(p, "投票先を選ぶ").click();
    const crew = p.locator("dialog .hp-crew");
    await expect(crew.locator(".hp-face svg")).toHaveCount(3);
    await crew.locator("button:enabled").first().click();
    await expect(p.locator("dialog .hp-bottom .hp-face svg")).toBeVisible();
    if (i === 1) {
      const target = await crew.locator("[aria-pressed=true] strong").innerText();
      for (const width of [639, 640, 844, 390]) {
        await p.setViewportSize({ width, height: width === 844 ? 390 : 844 });
        await expect(crew.locator("[aria-pressed=true] strong")).toHaveText(target);
        await expect(crew.locator("[aria-pressed=true]")).toBeInViewport({ ratio: 0.95 });
        await expectBoardBelowHeader(p);
      }
    }
    await p.getByRole("button", { name: /に1票を投じる/ }).click();
    if (!i) {
      await expect(p.locator(".hp-voters")).toContainText("→");
      await p.evaluate(() => localStorage.removeItem("game-logs-" + location.pathname.slice(-4)));
      await p.reload();
      await expect(p.locator(".game-log-entry").first()).toContainText("食料不足");
      await expect(p.locator(".hp-voters")).toContainText("→");
      await expect(p.locator(".hp-voters .hp-face")).toHaveCount(4);
      await expect(pages[1].locator(".hp-voters")).not.toContainText("→");
      await expect(pages[1].locator(".hp-voters .hp-face")).toHaveCount(3);
    }
  }
  const nominee = await turn(".hp-phase button:has-text('助けを求める')");
  await button(nominee, "助けを求める").click();
  await expect(host.locator(".hp-phase")).toContainText("救済を求めています");
  await expect(host.locator(".hp-voters .hp-face")).toHaveCount(6);
  await expect(host.locator(".hp-tally .hp-face")).toHaveCount(3);
  await expect(host.locator(".hp-nominee .hp-face")).toHaveCount(1);
  await button(nominee, "脱落を受け入れる").click();
  await nominee.getByRole("dialog").getByRole("button", { name: "脱落を受け入れる" }).click();
  await expect(nominee.locator(".hp-watch")).toBeVisible();
  await advance("翌朝へ進む");
  await day(2);
  await advance("最終確認へ");
  for (const p of pages.filter((p) => p !== nominee)) {
    await button(p, "自分の分を断念する").click();
    await p.getByRole("dialog").getByRole("button", { name: "自分の分を断念する" }).click();
  }
  for (const p of pages) {
    await expect(p.locator(".hp-finale")).toContainText("全員敗北");
    await expect(p.locator(".hp-finale")).not.toContainText("引き分け");
    if (p !== host) await button(p, "再戦を希望する").click();
  }
  await button(host, "再戦する").click();
  await button(host, "このメンバーで再戦").click();
  for (const p of pages) {
    await expect(p.locator(".hp-card")).toHaveCount(4);
    await expect(p.locator(".hp-phase")).toHaveCount(1);
    await expect(p.locator(".hp-phase")).toContainText("無人島に漂着");
  }
  expect(errors).toEqual([]);
});

test("ヘルパゴスの12人卓で長い名前の投票先と共通アイコンを回転後も確認できる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/__dev/games/hellapagos/vote?board=1");
  await button(page, "投票先を選ぶ").click();
  const crew = page.locator("dialog .hp-crew");
  await expect(crew.locator(".hp-face svg")).toHaveCount(12);
  const last = crew.getByRole("button", { name: /とても長い参加者名/ });
  await last.click();
  const confirm = page.getByRole("button", { name: /とても長い参加者名.*に1票を投じる/ });
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(last.locator(".hp-face")).toBeInViewport({ ratio: 0.99 });
    await expect(confirm).toBeInViewport({ ratio: 0.99 });
    await expect(confirm.locator(".hp-face svg")).toBeVisible();
    await expect
      .poll(async () => {
        const row = await last.boundingBox();
        const footer = await confirm.boundingBox();
        return !!row && !!footer && row.y + row.height <= footer.y;
      })
      .toBe(true);
  }
  await confirm.click();
  await expect(page.locator(".hp-voters .hp-arrow")).toHaveCount(1);
  await expect(page.locator(".hp-voters .hp-face")).toHaveCount(13);
});
