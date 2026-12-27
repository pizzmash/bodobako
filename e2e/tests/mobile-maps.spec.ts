import { expect, test, type Page } from "@playwright/test";
import { pairTest } from "../fixtures/room";

test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, contextOptions: { reducedMotion: "reduce" } });

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

const city = pairTest("シティチェイス");

city("シティチェイスはヘリの仮置き中に対戦が終了してもゲーム内から退出できる", async ({
  pair: { pageA: police, pageB: fugitive },
}) => {
  await police.getByRole("button", { name: /Bob/ }).tap();
  await button(police, "交差点 1行1列").tap();
  await expect(button(police, "H1をここに配置")).toBeEnabled();
  fugitive.once("dialog", dialog => dialog.accept());
  await fugitive.goBack();
  await expect(fugitive).toHaveURL("/");
  await expect(button(police, "ロビーに戻る")).toBeInViewport({ ratio: .99 });
  await expect(button(police, "H1をここに配置")).toHaveCount(0);
  await button(police, "ロビーに戻る").tap();
  await expect(police).toHaveURL("/");
});

city("シティチェイスはゲームタブで配置・取消・追跡・潜伏先の移動・捜索を完結できる", async ({
  pair: { pageA: police, pageB: fugitive },
}) => {
  await fugitive.setViewportSize({ width: 390, height: 844 });
  await police.getByRole("button", { name: /Bob/ }).tap();
  await expect(police.getByRole("group", { name: "陣営と担当ヘリ" })).toContainText(/Bob\s*犯人/);
  const first = button(police, "交差点 1行1列");
  await expect(first).toBeInViewport({ ratio: 0.99 });
  await expect(button(police, "交差点 4行4列")).toBeInViewport({ ratio: 0.99 });
  expect((await first.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  await first.tap();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await button(police, "取消").tap();
  await expect(first).toHaveAttribute("aria-pressed", "false");
  await expect(fugitive.getByRole("button", { name: /^交差点/ })).toHaveCount(0);

  for (const [index, position] of ["1行1列", "4行4列", "2行2列"].entries()) {
    await button(police, `交差点 ${position}`).tap();
    await button(police, `H${index + 1}をここに配置`).tap();
    await expect(button(police, `交差点 ${position}`)).toHaveCount(0);
  }
  await button(fugitive, "ビル 5行4列").tap();
  await button(fugitive, "ここに潜伏").tap();
  await expect(fugitive.getByText("T", { exact: true })).toBeVisible();
  await expect(police.getByText("ROUND 1 / 11")).toBeVisible();
  await expect(police.getByText("T", { exact: true })).toHaveCount(0);

  await button(police, "交差点 1行2列").tap();
  await button(police, "H1をここに移動").tap();
  await button(police, "ビル 4行5列").tap();
  await button(police, "このビルを捜索").tap();
  await expect(police.getByText("痕跡なし")).toBeVisible();
  await button(police, "交差点 2行3列").tap();
  await button(police, "H3をここに移動").tap();
  await button(fugitive, "ビル 5行5列").tap();
  await button(fugitive, "ここに移動").tap();
  await expect(police.getByText("ROUND 2 / 11")).toBeVisible();

  await button(police, "交差点 1行1列").tap();
  await button(police, "H1をここに移動").tap();
  await button(police, "ビル 5行5列").tap();
  await button(police, "このビルを捜索").tap();
  await expect(police.getByText("あなたの勝ちです！")).toBeVisible();
  await expect(fugitive.getByText("警察の勝利")).toBeVisible();
  await expect(police.getByText("T", { exact: true })).toBeVisible();
  for (const [width, height] of [[320, 568], [520, 320]]) {
    await police.setViewportSize({ width, height });
    await expect(button(police, "再戦する")).toBeInViewport({ ratio: .99 });
    await expect(button(police, "ロビーに戻る")).toBeInViewport({ ratio: .99 });
    await expect(police.getByText("T", { exact: true })).toBeInViewport({ ratio: .99 });
  }
  await button(police, "再戦する").tap();
  await expect(button(police, "このメンバーで再戦")).toBeInViewport();
});

test("シティチェイスは4人卓の横向きでも全席から選べ、回転しても交差点の選択を保つ", async ({ page }) => {
  await page.setViewportSize({ width: 520, height: 320 });
  await page.goto("/__dev/games/citychase/full?board=1");
  const roles = page.locator("[data-game-board]").getByRole("button");
  await expect(roles).toHaveCount(4);
  await expect(roles.last()).toBeInViewport({ ratio: 0.99 });
  await expect.poll(() => page.locator("[data-game-board]").evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
  await roles.last().tap();
  const roster = page.getByRole("group", { name: "陣営と担当ヘリ" });
  await expect(roster.getByText("警察")).toHaveCount(3);
  await expect(roster.getByText("犯人")).toHaveCount(1);
  // 長い名前に押し出されてもグループ自体は画面内に残るため、右端のバッジを確認する。
  for (const label of ["H1", "H2", "H3", "犯人"]) {
    await expect(roster.getByText(label, { exact: true })).toBeInViewport({ ratio: .99 });
  }
  const selected = button(page, "交差点 4行4列");
  await selected.tap();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "取消")).toBeInViewport({ ratio: 0.99 });
});

test("ハイパーロボットは指で色と方向を選べ、回転やギブアップの取消後も同じ盤面で解答できる", async ({ page }) => {
  await page.goto("/__dev/games/hyper-robot/solving?board=1");
  const red = button(page, "赤ロボットを選択");
  const down = page.getByRole("button", { name: /^下に移動/ });
  await expect(red).toBeInViewport({ ratio: 0.99 });
  await expect(red).toHaveAttribute("aria-pressed", "true");
  await button(page, "青ロボットを選択").tap();
  await expect(red).toHaveAttribute("aria-pressed", "false");
  await red.tap();
  await expect(red).toHaveAttribute("aria-pressed", "true");
  for (const [width, height] of [[639, 844], [640, 844], [844, 390], [568, 320], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole("region", { name: "16×16の盤面" })).toBeInViewport({ ratio: 0.99 });
    await expect(red).toHaveAttribute("aria-pressed", "true");
    const chip = page.getByRole("img", { name: "中央の目的地チップ、赤ロボ、炎、F14" });
    await expect(chip).toBeInViewport({ ratio: .99 });
    const offset = await chip.evaluate(el => {
      const board = el.parentElement!.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      return Math.hypot(rect.left + rect.width / 2 - board.left - board.width / 2,
        rect.top + rect.height / 2 - board.top - board.height / 2);
    });
    expect(offset).toBeLessThan(1);
    await expect(down).toBeInViewport({ ratio: 0.99 });
  }
  await down.tap();
  await expect(down).toBeDisabled();
  await expect(page.locator(".hr-moves strong")).toHaveText("7");
  await button(page, "ギブアップ").tap();
  await button(page, "戻る").tap();
  await expect(red).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^右に移動/ }).tap();
  await expect(page.getByText("チップを獲得！")).toBeVisible();
  await page.getByRole("button", { name: /^次のターゲットへ/ }).tap();
  await expect(page.getByLabel("チップ 1 / 5 枚")).toBeVisible();
  await expect(button(page, "宣言する")).toBeInViewport({ ratio: 0.99 });
});

test("ハイパーロボットは10人卓でも設定・宣言・更新・確定をタブに隠さず行える", async ({ page }) => {
  await page.goto("/__dev/games/hyper-robot/full?board=1");
  await button(page, "全員の情報を開く（10人）").tap();
  await expect(page.getByRole("dialog", { name: "参加者" }).getByRole("listitem")).toHaveCount(10);
  await button(page, "閉じる").tap();
  await button(page, "チップ数を増やす").tap();
  await expect(button(page, "ゲーム開始")).toBeInViewport({ ratio: 0.99 });
  await button(page, "ゲーム開始").tap();
  await expect(page.getByLabel("チップ 0 / 4 枚")).toHaveCount(10);
  await button(page, "遊び方").tap();
  await button(page, "ホスト操作・この目標をスキップ").tap();
  await button(page, "スキップ").tap();
  await expect(page.getByText("残り目標: 15 / 17")).toBeVisible();
  await button(page, "増やす").tap();
  await button(page, "宣言する").tap();
  await button(page, "遊び方").tap();
  await expect(button(page, "ホスト操作・この目標をスキップ")).toHaveCount(0);
  await button(page, "閉じる").tap();
  await button(page, "減らす").tap();
  await button(page, "更新").tap();
  await expect(button(page, "宣言を確定する（1手）")).toBeInViewport({ ratio: 0.99 });
  await button(page, "宣言を確定する（1手）").tap();
  await expect(page.getByText("最少 1手")).toBeVisible();
  await expect(button(page, "確定を取り消す")).toBeInViewport({ ratio: 0.99 });
  await button(page, "全員の情報を開く（10人）").tap();
  const scores = page.getByRole("dialog", { name: "チップと宣言一覧" });
  await expect(scores.getByRole("listitem")).toHaveCount(10);
  await expect(scores.getByText("確定済み")).toBeVisible();
  await button(page, "閉じる").tap();
  await expect(button(page, "確定を取り消す")).toBeEnabled();
});

test("シティチェイスで縦横と画面幅を切り替えてもヘッダーと地図が同時に収まる", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/__dev/games/citychase/pursuit?board=1");
  const header = page.getByRole("banner");
  const room = header.getByText("ROOM", { exact: true });
  const map = page.getByRole("region", { name: "市街地の地図" });
  await expect(map).toBeVisible();
  for (const [width, height] of [[390, 844], [440, 820], [844, 390], [568, 320], [520, 320], [480, 320], [640, 844]]) {
    await page.setViewportSize({ width, height });
    if (width < 640) await expect(room).toBeHidden();
    else await expect(room).toBeVisible();
    await expect(map).toBeInViewport({ ratio: .99 });
    await expect.poll(() => page.locator(".cc-night").evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await expect(header.getByRole("button", { name: "アカウントメニューを開く" })).toBeInViewport({ ratio: .99 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
});
