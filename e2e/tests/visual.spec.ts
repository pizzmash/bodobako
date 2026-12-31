import { expect, test, type Page } from "@playwright/test";
import { stabilizeFonts } from "../fixtures/visual";

test.use({ contextOptions: { reducedMotion: "reduce" }, locale: "ja-JP", timezoneId: "Asia/Tokyo", deviceScaleFactor: 1 });

const sizes = [
  [1440, 900], [768, 1024], [844, 390], [640, 844], [639, 844], [390, 844], [320, 568],
] as const;

test("初回の名前入力と再訪時のルーム参加を、ロビーの写真と一緒に表示する", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("textbox", { name: "プレイヤー名入力" }).fill("あおい");
  await stabilizeFonts(page);
  const checkLobby = async (file: string) => {
    await page.locator("main img").evaluateAll(images => Promise.all(
      images.filter(img => img.getBoundingClientRect().top < innerHeight)
        .map(img => (img as HTMLImageElement).decode()),
    ));
    await expect(page).toHaveScreenshot(file, { animations: "disabled", maxDiffPixelRatio: 0.002 });
  };
  await checkLobby("lobby-entry-1440.png");
  await page.emulateMedia({ colorScheme: "dark" });
  await checkLobby("lobby-entry-dark-1440.png");
  await page.getByRole("button", { name: "ゲームを始める" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("textbox", { name: "ルームコード入力" })).toBeVisible();
  await checkLobby("lobby-join-dark-390.png");
  await page.emulateMedia({ colorScheme: "light" });
  await checkLobby("lobby-join-390.png");
});

async function inspect(page: Page, scene: string) {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`/__dev/games/${scene}?board=1`);
  const duel = scene === "bluffit/duel";
  const coyote = scene === "coyote/full";
  const action = page.getByRole("button", { name: duel ? "相手の伏せ札をめくる" : coyote ? "遊び方" : /ギブアップ/ });
  await expect(action).toBeVisible({ timeout: 10_000 });
  await stabilizeFonts(page);
  for (const [width, height] of sizes) {
    await test.step(`${width} × ${height}`, async () => {
      await page.setViewportSize({ width, height });
      // モーダル中は背景が inert になるため DOM 上のタブを確認する。
      await expect(page.locator("button").filter({ hasText: /^プレイヤー$/ })).toHaveCount(width < 640 || (width < 1024 && height <= 540) ? 1 : 0);
      await expect(action).toBeEnabled();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      if (duel) {
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeInViewport({ ratio: 0.99 });
      }
      if (coyote) {
        await expect(page.locator(".cy-seat")).toHaveCount(9);
        await expect(page.getByRole("main")).toBeInViewport({ ratio: 0.99 });
      }
      if (scene === "hyper-robot/solving") {
        await expect(page.getByRole("img", { name: "中央の目的地チップ、赤ロボ、炎、F14" })).toBeInViewport({ ratio: 0.99 });
        await expect(page.getByRole("region", { name: "16×16の盤面" })).toBeInViewport({ ratio: 0.99 });
        await expect(action).toBeInViewport({ ratio: 0.99 });
      }
      if (width === 1440 || width === 390) {
        await expect(page).toHaveScreenshot(`${scene.replace("/", "-")}-${width}.png`, {
          animations: "disabled", maxDiffPixelRatio: 0.002,
        });
      }
    });
  }
  // 最小幅でも必要な操作まで到達できる。タブはモーダルを閉じてから確認する。
  await action.click();
  if (duel) {
    await page.getByRole("button", { name: "テーブルへ" }).click();
  } else if (coyote) {
    await expect(page.getByText("月夜の駆け引き · 遊び方")).toBeVisible();
    await page.keyboard.press("Escape");
  } else {
    await page.getByRole("button", { name: "ギブアップする", exact: true }).click();
    await expect(page.getByRole("heading", { name: /かえで.*解答中/ })).toBeVisible();
  }
  await page.getByRole("button", { name: "プレイヤー", exact: true }).click();
  await expect(page.getByText("ゲームログ", { exact: true })).toBeVisible();
  if (scene === "hyper-robot/solving") {
    const next = page.locator('.bb-seat[aria-current="true"]');
    await expect(next.getByRole("button", { name: "かえで の情報を表示" })).toBeVisible();
    await expect(next.getByText("手番", { exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "ゲーム", exact: true }).click();
  await expect(page.getByText("ゲームログ", { exact: true })).not.toBeVisible();
  expect(errors).toEqual([]);
}

for (const scene of ["bluffit/duel", "coyote/full", "hyper-robot/solving"]) {
  test(`表示と操作の回帰検証 ${scene}`, async ({ page }) => inspect(page, scene));
}

for (const [game, width, height, colorScheme] of [
  ["blokus", 1440, 900, "light"],
  ["blokus-trigon", 390, 844, "dark"],
] as const) {
  test(`表示と操作の回帰検証 ${game} 中盤の駒の輪郭と直前の配置`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    await page.goto(`/__dev/games/${game}/midgame?board=1`);
    await expect(page.locator("path.blk-piece")).toHaveCount(32);
    await stabilizeFonts(page);
    await expect(page).toHaveScreenshot(`${game}-midgame-${colorScheme}-${width}.png`, {
      animations: "disabled", maxDiffPixelRatio: 0.002,
    });
    // 文字の描画環境に影響されない盤面だけ、細い面取りと表面の色むらを区別する。
    await expect(page.locator(".blk-main-board")).toHaveScreenshot(`${game}-board-${colorScheme}-${width}.png`, {
      animations: "disabled", threshold: 0.05, maxDiffPixelRatio: 0.002,
    });
  });
}

test("ciao-ciao PCの吊り橋で4人のコマを見ながら宣言し、移動先を確認できる", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/__dev/games/ciao-ciao/full?board=1");
  const board = page.locator("[data-game-board]");
  const bridge = board.getByRole("group", { name: "橋", exact: true });
  const sign = board.locator(".ciao-sign");
  await expect(sign).toContainText("あなたのターン");
  await expect(sign).toContainText("ゴールまで あと 10 マス");
  await expect(bridge.locator(".ciao-bubbles > div")).toHaveCount(4);
  await board.locator(".ciao-jungle img").evaluate((img: HTMLImageElement) => img.decode());
  await stabilizeFonts(page);
  await board.getByRole("button", { name: "サイコロを振る" }).click();
  await board.getByRole("button", { name: "4", exact: true }).click();
  await expect(board.getByText("×は必ずウソになります")).toBeVisible();
  await expect(page).toHaveScreenshot("ciao-ciao-full-1280.png", {
    animations: "disabled", maxDiffPixelRatio: 0.002,
  });

  const declare = board.getByRole("button", { name: "「4」と宣言する" });
  for (const [width, height] of [[1024, 600], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await expect(bridge).toBeInViewport({ ratio: 0.99 });
    await expect(declare).toBeInViewport({ ratio: 0.99 });
    const deck = (await bridge.boundingBox())!;
    const panel = (await board.locator(".ciao-declare").boundingBox())!;
    expect(deck.y + deck.height).toBeLessThan(panel.y);
  }
  await declare.click();
  await expect(sign).toContainText("あなたの宣言「4」");
  await expect(sign).toContainText(/スタート.*4マス目/);
  await expect(bridge.getByRole("group", { name: "4 移動先" })).toBeVisible();
  await expect(board.getByText("が判断しています")).toBeVisible();
});

test.describe("スマホの盤面と手札", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("sonic-restaurant 注文開始の看板は横持ちでも盤面内に収まる", async ({ page }) => {
    const start = new Date("2026-01-01T00:00:00Z");
    await page.clock.install({ time: start });
    await page.clock.pauseAt(start.getTime() + 1000);
    await page.goto("/__dev/games/sonic-restaurant/initial?board=1");
    const countdown = page.locator(".sr-countdown");
    // 盤面の遅延読み込みが終わるまで React のタイマーも進める。
    await expect.poll(async () => {
      await page.clock.runFor(300);
      return countdown.count();
    }).toBe(1);
    for (const number of ["3", "2", "1"]) {
      await expect(countdown).toHaveText(number);
      await page.clock.fastForward(1100);
    }
    await expect(countdown).toHaveText("注文開始");
    await stabilizeFonts(page);
    await expect(page).toHaveScreenshot("sonic-restaurant-start-390.png", {
      animations: "disabled", maxDiffPixelRatio: 0.002,
    });
    await page.setViewportSize({ width: 568, height: 320 });
    const board = page.locator("[data-game-board]");
    await expect(page.getByRole("button", { name: "ゲーム", exact: true })).toBeVisible();
    const bounds = (await board.boundingBox())!;
    const sign = (await countdown.locator(".sr-countdown-sign").boundingBox())!;
    expect(sign.y).toBeGreaterThanOrEqual(bounds.y);
    expect(sign.y + sign.height).toBeLessThanOrEqual(bounds.y + bounds.height);
    expect(sign.x).toBeGreaterThanOrEqual(bounds.x);
    expect(sign.x + sign.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    await page.clock.fastForward(1800);
    await expect(countdown).toHaveCount(0);
  });

  test("共通プレイヤー欄の色分けと手番の強調", async ({ page }) => {
    await page.goto("/__dev/games/aiuebattle/battle?board=1");
    await page.getByRole("button", { name: "プレイヤー", exact: true }).tap();
    await expect(page.getByRole("button", { name: /の情報を表示$/ })).toHaveCount(5);
    const current = page.locator('.bb-seat[aria-current="true"]');
    await expect(current.getByText("手番", { exact: true })).toBeVisible();
    await expect(current.getByRole("button", { name: "あおい の情報を表示" })).toBeVisible();
    await expect(current).toHaveCSS("box-shadow", "none");
    await expect(current).toHaveCSS("border-left-width", "0px");
    await stabilizeFonts(page);
    await expect(page).toHaveScreenshot("player-cards-390.png", {
      animations: "disabled", maxDiffPixelRatio: 0.002,
    });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page).toHaveScreenshot("player-cards-dark-390.png", {
      animations: "disabled", maxDiffPixelRatio: 0.002,
    });
  });

  for (const scene of ["nana/full", "ciao-ciao/full", "sonic-restaurant/order"]) {
    test(scene, async ({ page }) => {
      await page.goto(`/__dev/games/${scene}?board=1`);
      const board = page.locator("[data-game-board]");
      await expect(board.locator(":scope > :visible").first()).toBeVisible();
      await stabilizeFonts(page);
      if (scene === "nana/full") {
        const hand = board.getByRole("region", { name: "あなたの手札" });
        await expect(hand.getByRole("button")).toHaveText([/MIN/, /MAX/]);
      } else if (scene === "ciao-ciao/full") {
        await board.locator(".ciao-jungle img").evaluate((img: HTMLImageElement) => img.decode());
        await board.getByRole("button", { name: "サイコロを振る" }).tap();
        await board.getByRole("button", { name: "4", exact: true }).tap();
      } else {
        await expect(board.getByRole("status")).toContainText("チャー ＋ シュー");
        await expect(board.getByRole("button", { name: "メン", exact: true })).toBeEnabled();
        await expect(board.getByRole("button", { name: "エビ", exact: true })).toBeEnabled();
      }
      await expect(page).toHaveScreenshot(`${scene.replace("/", "-")}-390.png`, {
        animations: "disabled", maxDiffPixelRatio: 0.002,
      });
    });
  }
});

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test.describe(`ゲーム内の全員の情報と操作先 ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width === 390 });

    for (const scene of ["aiuebattle/battle", "citychase/pursuit", "nyamens/repair"]) {
      test(scene, async ({ page }) => {
        await page.goto(`/__dev/games/${scene}?board=1`);
        const board = page.locator("[data-game-board]");
        await expect(board.locator(":scope > :visible").first()).toBeVisible();
        await stabilizeFonts(page);

        if (scene === "aiuebattle/battle") {
          await board.getByRole("button", { name: "か", exact: true }).click();
          await expect(board.getByRole("status")).toContainText("ヒット！");
          await expect(board.locator(".ab-revealed")).toHaveCount(2);
        } else if (scene === "citychase/pursuit") {
          const map = board.getByRole("region", { name: "市街地の地図" });
          await expect(map.getByRole("button", { name: /^ビル/ })).toHaveCount(4);
          await expect(map.getByRole("button", { name: /^交差点/ })).toHaveCount(4);
          await expect(map.getByText("T", { exact: true })).toHaveCount(0);
        } else {
          await board.getByRole("group", { name: "公開カード" }).getByRole("button", { name: "22" }).click();
          await expect(board.getByRole("button", { name: /アップに置く/ })).toBeEnabled();
          await expect(board.getByRole("button", { name: /リサイクル/ })).toBeDisabled();
        }
        await expect(page).toHaveScreenshot(`${scene.replace("/", "-")}-${width}.png`, {
          animations: "disabled", maxDiffPixelRatio: 0.002,
        });
      });
    }
  });
}
