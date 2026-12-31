import { expect, test, type Page } from "@playwright/test";

const canvas = "rgb(17, 20, 25)";
const panel = "rgb(32, 36, 43)";
const white = "rgb(255, 255, 255)";

function trigger(page: Page) {
  return page.getByRole("button", { name: /^表示テーマを変更/ });
}

async function selectTheme(page: Page, name: "自動" | "ライト" | "ダーク") {
  await trigger(page).click();
  const picker = page.getByRole("group", { name: "表示テーマ" });
  await picker.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(picker).toBeHidden();
  await expect(trigger(page)).toHaveAccessibleName(`表示テーマを変更（現在は${name}）`);
}

test("初回は端末に追従し、手動選択は再読み込み後も維持し、自動で追従に戻る", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const lobby = page.getByRole("main");
  const logo = page.getByRole("img", { name: "ボド箱", exact: true });
  await expect(lobby).toHaveCSS("background-color", canvas);
  await expect(logo).toHaveCSS("color", white);
  await expect.poll(() => logo.evaluate(el => (el as SVGGraphicsElement).getBBox().width)).toBeGreaterThan(80);
  const input = page.getByRole("textbox", { name: "プレイヤー名入力" });
  await input.fill("あおい");

  await trigger(page).press("Enter");
  await page.keyboard.press("Tab");
  const system = page.getByRole("button", { name: /^自動/ });
  await expect(system).toBeFocused();
  await expect(system).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(lobby).toHaveCSS("background-color", white);
  await expect(logo).toHaveCSS("color", "rgb(25, 57, 103)");
  await expect(input).toHaveValue("あおい");
  await page.reload();
  await expect(lobby).toHaveCSS("background-color", white);
  await expect(trigger(page)).toHaveAccessibleName(/ライト/);

  await page.emulateMedia({ colorScheme: "light" });
  await selectTheme(page, "ダーク");
  await page.reload();
  await expect(lobby).toHaveCSS("background-color", canvas);
  await selectTheme(page, "自動");
  await expect(lobby).toHaveCSS("background-color", white);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(lobby).toHaveCSS("background-color", canvas);
  expect(await page.evaluate(() => localStorage.getItem("bodobako:theme"))).toBeNull();
});

test("別タブの変更が、開いているアカウントメニューと待機室にも反映される", async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "プレイヤー名入力" });
  await input.fill("あおい");
  await input.press("Enter");
  await page.getByRole("button", { name: "アカウントメニューを開く" }).click();
  const menu = page.getByRole("dialog", { name: "アカウントメニュー" });
  await expect(menu).toBeVisible();
  const other = await context.newPage();
  await other.goto("/");
  await selectTheme(other, "ダーク");
  await expect(menu).toHaveCSS("background-color", panel);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "コヨーテのルームを作成" }).click();
  const waiting = page.getByRole("dialog", { name: "コヨーテの待機室" });
  await expect(waiting).toHaveCSS("background-color", panel);
  await selectTheme(other, "ライト");
  await expect(waiting).toHaveCSS("background-color", white);
  await waiting.getByRole("button", { name: "退出する" }).click();
  await other.close();
});

test("保存に失敗しても、開いているタブでは配色を選べる", async ({ page }) => {
  await page.addInitScript(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "bodobako:theme") throw new DOMException("容量不足", "QuotaExceededError");
      save.call(this, key, value);
    };
  });
  await page.goto("/");
  await selectTheme(page, "ダーク");
  await expect(page.getByRole("main")).toHaveCSS("background-color", canvas);
  await trigger(page).press("Enter");
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toBeFocused();
  await expect(page.getByRole("group", { name: "表示テーマ" })).toBeHidden();
});

test("対戦中はプレイヤー欄の補足を地色に載せ、識別色と盤面の配色を保持する", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 844 });
  await page.goto("/__dev/games/coyote/full?board=1&viewer=b");
  const cards = page.locator(".bb-seat");
  await expect(cards).toHaveCount(10);
  const colors = () => cards.evaluateAll(seats => seats.map(el =>
    getComputedStyle(el).getPropertyValue("--bb-seat-color"),
  ));
  const boardColors = () => page.locator(".cy-board").evaluate(el => {
    const { colorScheme, color, backgroundImage } = getComputedStyle(el);
    return { colorScheme, color, backgroundImage };
  });
  const accents = await colors();
  const board = await boardColors();
  const first = cards.first();
  const before = await first.evaluate(el => getComputedStyle(el).backgroundColor);
  await selectTheme(page, "ダーク");
  await expect(first).not.toHaveCSS("background-color", before);
  await expect(first.locator(".bb-seat-detail")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(first.getByText(/ライフ/)).toHaveCSS("color", "rgb(213, 220, 230)");
  expect(await colors()).toEqual(accents);
  expect(await boardColors()).toEqual(board);
  await page.setViewportSize({ width: 639, height: 844 });
  await page.getByRole("button", { name: "プレイヤー", exact: true }).click();
  await expect(first).toBeVisible();
  await first.getByRole("button", { name: /の情報を表示/ }).click();
  await expect(page.getByRole("dialog", { name: "参加者情報" })).toHaveCSS("background-color", panel);
});

test("盤面上の共通の結果カードと再戦ダイアログにもダークを適用する", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/__dev/games/nana/finish?board=1");
  await page.getByRole("button", { name: "確認してセット獲得" }).click();
  const result = page.locator(".bb-result");
  await expect(result).toHaveCSS("background-color", panel);
  await result.getByRole("button", { name: /再戦/ }).click();
  await expect(page.getByRole("dialog", { name: /再戦希望者/ })).toHaveCSS("background-color", panel);
});

test("カード内の操作ボタンはテーマに合わせ、盤面側の手札は元の配色で操作を反映する", async ({ page }) => {
  await page.goto("/__dev/games/nana/full?board=1");
  const board = page.locator("[data-game-board]");
  const hand = board.getByRole("region", { name: "あなたの手札" });
  const button = page.locator(".bb-seat").getByRole("button", { name: /の最小をめくる/ }).first();
  await expect(button).toHaveCSS("background-color", white);
  await expect(hand).toHaveCSS("background-color", white);
  await selectTheme(page, "ダーク");
  await expect(button).toHaveCSS("background-color", "rgb(21, 26, 34)");
  await expect(hand).toHaveCSS("background-color", white);
  await button.click();
  await expect(board.getByRole("group", { name: "今ターンのカード" })).toContainText("2");
});

for (const game of ["blokus", "blokus-trigon"]) {
  test(`${game} 盤・ピース一覧・操作部がテーマに追従し、選択と向きを保つ`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto(`/__dev/games/${game}/initial?board=1`);
    const board = page.locator("[data-game-board]");
    const surface = board.locator(".blk-surface");
    const piece = board.getByRole("button", { name: /^青のピース8・/ });
    await piece.click();
    const rotate = board.getByRole("button", { name: "回転", exact: true });
    const preview = board.getByRole("img", { name: /^ピース8の向き/ });
    await rotate.press("Enter");
    const orientation = await preview.getAttribute("aria-label");
    const bounds = await surface.boundingBox();
    const colors = () => board.evaluate(el => {
      const style = (selector: string) => getComputedStyle(el.querySelector(selector)!);
      return {
        cell: style('linearGradient[id$="-cell"] stop').stopColor,
        tray: style(".blk-palette-item").backgroundColor,
        button: style(".blk-rotate .bb-face").backgroundColor,
        piece: style(".blk-preview").color,
      };
    });
    const light = await colors();
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(board).toHaveCSS("background-color", canvas);
    const dark = await colors();
    expect(dark.cell).not.toBe(light.cell);
    expect(dark.tray).not.toBe(light.tray);
    expect(dark.button).not.toBe(light.button);
    expect(dark.piece).toBe(light.piece);

    await selectTheme(page, "ライト");
    await expect(board).toHaveCSS("background-color", white);
    await expect.poll(colors).toEqual(light);
    await selectTheme(page, "ダーク");
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(colors).toEqual(dark);
    await expect(piece).toHaveAttribute("aria-pressed", "true");
    await expect(preview).toHaveAttribute("aria-label", orientation!);
    expect(await surface.boundingBox()).toEqual(bounds);
  });
}
