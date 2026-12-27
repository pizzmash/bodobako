import { expect, test as base, type Locator, type Page } from "@playwright/test";
import type { HyperRobotState } from "../../packages/shared/src/games/hyper-robot/types";
import { startMatch } from "../fixtures/room";
import { findRoute } from "../helpers/hyperRobotRoute";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const field = (page: Page) => page.getByRole("spinbutton", { name: "宣言手数" });
const queue = (page: Page) => page.getByTestId("bid-list");
const game = (page: Page) => page.getByRole("main", { name: "ハイパーロボット" });

interface Duel {
  host: Page;
  guest: Page;
  state: () => HyperRobotState;
}

const test = base.extend<{ duel: Duel }>({
  duel: async ({ browser }, runTest) => {
    const host = await browser.newPage();
    const guest = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true });
    let current!: HyperRobotState;
    host.on("websocket", (ws) => ws.on("framereceived", ({ payload }) => {
      const data = JSON.parse(String(payload));
      if (data.state) current = data.state;
    }));

    try {
      await startMatch([host, guest], "ハイパーロボット", ["Alice", "Bob"]);
      await expect(host.getByText("ゲーム設定")).toBeVisible();
      await expect(guest.getByText("ホストの設定を待っています...")).toBeVisible();
      await runTest({ host, guest, state: () => current });
    } finally {
      await Promise.all([host.close(), guest.close()]);
    }
  },
});

async function begin({ host, guest }: Duel) {
  await button(host, "ゲーム開始").click();
  for (const page of [host, guest]) await expect(page.getByText("宣言フェーズ")).toBeVisible();
}

async function bid(page: Page, count: number) {
  await field(page).fill(String(count));
  await button(page, "宣言する").click();
  await button(page, "宣言を確定する").click();
}

async function giveUp(page: Page) {
  await button(page, "ギブアップ").click();
  await page.getByRole("dialog").getByRole("button", { name: "ギブアップ" }).click();
}

// 目標への到達以外の、実際に盤面に示された経路を使う。
async function nonWinningStep(page: Page) {
  for (const color of ["銀", "赤", "黄", "緑", "青"]) {
    await button(page, color + "ロボットを選択").click();
    const routes = page.locator('.hr-route[data-goal="false"]');
    if (await routes.count()) {
      await routes.first().click();
      return;
    }
  }
  throw new Error("ゴール以外に移動できるロボットがありません");
}

async function everyonePass({ host, guest, state }: Duel) {
  const round = state().round;
  await button(host, "今回はパス").click();
  await expect(queue(guest).getByRole("list")).toContainText("パス");
  await button(guest, "今回はパス").tap();
  await expect.poll(() => state().round).toBe(round + 1);
  await expect(queue(guest).getByRole("list")).not.toContainText("パス");
}

test.describe("ハイパーロボット", () => {
  test("設定はホストだけ。最初の宣言前は無期限で、1〜50手だけを宣言できる", async ({ duel }) => {
    const { host, guest } = duel;
    await expect(button(guest, "ゲーム開始")).toHaveCount(0);
    const chips = host.getByRole("spinbutton", { name: "勝利に必要なチップ数" });
    await expect(chips).toHaveValue("8");
    await chips.fill("18");
    await expect(button(host, "ゲーム開始")).toBeDisabled();
    await button(host, "1枚").click();
    await expect(host.getByRole("img", { name: /^中央の目的地チップ/ })).toHaveCount(0);
    await begin(duel);
    await expect(game(guest)).toContainText("チップ 0 / 1");
    for (const page of [host, guest]) await expect(page.getByRole("img", { name: /^中央の目的地チップ/ })).toBeVisible();
    await expect(host.getByRole("timer")).toHaveCount(0);
    await expect(button(host, "宣言を確定する")).toHaveCount(0);
    await expect(button(host, "減らす")).toBeDisabled();
    await field(host).fill("49");
    await button(host, "増やす").click();
    await expect(field(host)).toHaveValue("50");
    await expect(button(host, "増やす")).toBeDisabled();
    for (const value of ["", "0", "1.5", "51"]) {
      await field(host).fill(value);
      await expect(button(host, "宣言する")).toBeDisabled();
    }
  });

  test("宣言、更新、確定、取消、残り時間は再読み込み後も同期する", async ({ duel }) => {
    const { host, guest, state } = duel;
    await begin(duel);
    await button(host, "増やす").click();
    await button(host, "増やす").click();
    await button(host, "宣言する").click();
    for (const page of [host, guest]) {
      await expect(queue(page).getByText("3手", { exact: true })).toBeVisible();
      await expect(page.getByRole("timer")).toBeVisible();
    }
    await expect(game(host).getByRole("button", { name: "更新" })).toBeDisabled();
    await expect(button(host, "増やす")).toBeDisabled();
    await field(host).fill("4");
    await expect(button(host, "更新")).toBeDisabled();
    await expect(button(host, "宣言を確定する")).toHaveCount(0);
    await button(host, "3手に戻す").click();
    await expect(field(host)).toHaveValue("3");
    await button(host, "減らす").click();
    await expect(button(host, "宣言を確定する")).toHaveCount(0);
    await button(host, "更新").click();
    await expect(queue(guest)).toContainText("2手");
    await button(host, "宣言を確定する").click();
    await button(host, "確定を取り消す").click();
    await expect(button(host, "宣言を確定する")).toBeVisible();
    await expect.poll(async () => parseInt(await guest.getByRole("timer").innerText()), { timeout: 12_000 }).toBeLessThanOrEqual(55);
    await guest.reload();
    await expect(queue(guest)).toContainText("2手");
    await expect.poll(async () => parseInt(await guest.getByRole("timer").innerText()), { timeout: 12_000 }).toBeLessThanOrEqual(55);
    const seconds = Number((await guest.getByRole("timer").innerText()).replace(/\D/g, ""));
    expect(Math.abs(seconds - (state().deadlineAt! - Date.now()) / 1000)).toBeLessThan(2);
  });

  test("パスと取消、全員パス、ホストの手動スキップは区別される", async ({ duel }) => {
    const { host, guest, state } = duel;
    await begin(duel);
    await field(host).fill("13");
    await button(guest, "今回はパス").tap();
    await expect(queue(host).getByRole("list")).toContainText("パス");
    await button(guest, "パスを取り消す").tap();
    await expect(queue(host).getByRole("list")).not.toContainText("パス");
    const initial = state();
    await everyonePass(duel);
    expect(state().currentTarget).not.toEqual(initial.currentTarget);
    expect(state().robots).toEqual(initial.robots);
    await expect(field(host)).toHaveValue("1");
    await expect(game(host)).toContainText("全員パス");
    await button(guest, "遊び方").tap();
    await expect(button(guest, "ホスト操作")).toHaveCount(0);
    await button(guest, "閉じる").tap();
    await button(host, "遊び方").click();
    await button(host, "ホスト操作").click();
    await host.getByRole("dialog").getByRole("button", { name: "スキップ" }).click();
    // 各端末に届く順序は保証されない。双方の画面とホスト側の配信をそれぞれ待つ。
    for (const page of [guest, host]) await expect(game(page)).toContainText("ホストが目標をスキップ");
    await expect.poll(() => state().remainingTargets.length).toBe(14);
  });

  test("手数順で解答し、誤タップは戻せる。交代、再宣言、2回目の失敗で次の目標へ", async ({ duel }) => {
    const { host, guest, state } = duel;
    await begin(duel);
    await bid(guest, 4);
    await bid(host, 2);
    await expect(host.getByText("あなたの番！")).toBeVisible();
    await expect(queue(host).getByRole("listitem").first()).toHaveAttribute("aria-current", "step");
    await expect(queue(host).getByRole("listitem").first()).toContainText("2手");
    await expect(queue(host).getByRole("listitem").last()).toContainText("4手");
    await expect(button(guest, "ギブアップ")).toHaveCount(0);
    const target = state().currentTarget;
    await button(host, "ギブアップ").click();
    const modal = host.getByRole("dialog");
    await expect(modal).toContainText("Bob");
    await host.keyboard.press("ArrowDown");
    await modal.getByRole("button", { name: "戻る" }).click();
    await expect(host.getByText("あなたの番！")).toBeVisible();
    expect(state().moveCount).toBe(0);
    await giveUp(host);
    await expect(guest.getByText("あなたの番！")).toBeVisible();
    await expect(host.getByText("あなたの番！")).toHaveCount(0);
    await giveUp(guest);
    for (const page of [host, guest]) {
      await expect(page.getByText("再宣言ラウンド")).toBeVisible();
      await expect(page.getByRole("timer")).toBeVisible();
    }
    expect(state().currentTarget).toEqual(target);
    await button(guest, "今回はパス").tap();
    await bid(host, 8);
    await giveUp(host);
    await expect(guest.getByText("宣言フェーズ")).toBeVisible();
    await expect.poll(() => state().currentTarget).not.toEqual(target);
    expect(state().isRetry).toBe(false);
  });
});

test("ハイパーロボットで実際に2回ゴールし、チップ開示、自動進行、勝敗、再戦を同期する", async ({ duel }) => {
  test.setTimeout(90_000);
  const { host, guest, state } = duel;
  await host.getByRole("spinbutton").fill("2");
  await begin(duel);
  for (let round = 1; round <= 2; round++) {
    let route = findRoute(state());
    for (let skip = 0; !route && skip < 17; skip++) {
      await everyonePass(duel);
      route = findRoute(state());
    }
    if (!route) throw new Error("1周の間に1体で解ける目標がありませんでした");
    await bid(guest, route.moves.length);
    await button(host, "今回はパス").click();
    await expect(guest.getByText("あなたの番！")).toBeVisible();
    await expect(button(host, /ロボットを選択/)).toHaveCount(0);
    const index = ["red", "yellow", "green", "blue", "silver"].indexOf(route.color);
    const color = "赤黄緑青銀"[index];
    const names = { left: "左", right: "右", up: "上", down: "下" };
    if (round === 1) await button(guest, color + "ロボットを選択").tap();
    else await guest.keyboard.press(String(index + 1));
    for (const [i, dir] of route.moves.entries()) {
      const name = names[dir];
      if (round === 2) {
        await guest.keyboard.press("Arrow" + dir[0].toUpperCase() + dir.slice(1));
      } else if (i % 2) {
        await button(guest, name + "へ移動、停止位置").tap();
      } else {
        await button(guest, name + "に移動").tap();
      }
      await expect.poll(() => state().moveCount).toBe(i + 1);
      if (i < route.moves.length - 1) {
        await expect(game(guest).locator(".hr-moves strong")).toHaveText(String(route.moves.length - i - 1));
        await expect(game(host).getByRole("list", { name: "解答の手順" }).getByRole("listitem")).toHaveCount(i + 1);
      }
    }
    if (round === 1) {
      const positions = state().robots;
      for (const page of [host, guest]) await expect(game(page)).toContainText("チップを獲得");
      await expect(game(host)).toContainText("宣言フェーズ", { timeout: 12_000 });
      await expect(game(guest)).toContainText("宣言フェーズ");
      expect(state().robots).toEqual(positions);
      expect(state().moveCount).toBe(0);
    }
  }
  await expect(guest.getByText("あなたの勝ちです！")).toBeVisible();
  await expect(host.getByText("Bob の勝ちです")).toBeVisible();
  const final = state();
  await button(guest, "最後の解答を見る").tap();
  const slider = guest.getByRole("slider", { name: "手順を選ぶ" });
  await expect(slider).toHaveValue(String(final.moveCount));
  const reviewChip = guest.getByRole("img", { name: /^中央の目的地チップ/ });
  const goal = final.currentTarget!.position;
  await expect(reviewChip).toHaveAccessibleName(new RegExp(String.fromCharCode(65 + goal.col) + (goal.row + 1) + "$"));
  await expect(button(guest, "1手進む")).toBeDisabled();
  await slider.press("Home");
  await expect(game(guest)).toContainText("解答開始時の配置");
  await expect(reviewChip).toBeVisible();
  await expect(button(guest, "1手戻る")).toBeDisabled();
  const robot = final.robotsSnapshot.red;
  const start = String.fromCharCode(65 + robot.col) + (robot.row + 1);
  await expect(button(guest, `盤上の赤ロボット ${start}`)).toBeDisabled();
  await button(guest, "1手進む").tap();
  await expect(slider).toHaveValue("1");
  await button(guest, "結果に戻る").tap();
  await expect(host.getByText("Bob の勝ちです")).toBeVisible();
  expect(state()).toEqual(final);
  await button(guest, "再戦を希望する").tap();
  await host.setViewportSize({ width: 320, height: 568 });
  await button(host, "再戦する").click();
  await expect(button(host, "このメンバーで再戦")).toBeInViewport({ ratio: 0.99 });
  await button(host, "このメンバーで再戦").click();
  await expect(host.getByText("ゲーム設定")).toBeVisible();
  await expect(guest.getByText("ホストの設定を待っています...")).toBeVisible();
  expect(Object.values(state().chips)).toEqual([0, 0]);
});

test("手数切れと途中のギブアップで、それぞれ直ちに全5体の位置を復元する", async ({ duel }) => {
  const { host, guest, state } = duel;
  await begin(duel);
  const initial = state();
  await bid(guest, 3);
  await bid(host, 1);

  await nonWinningStep(host);
  await expect(guest.getByText("あなたの番！")).toBeVisible();
  await expect(game(guest)).toContainText("手数切れ");
  await expect.poll(() => state().currentBidIndex).toBe(1);
  expect(state().robots).toEqual(initial.robots);
  expect(state().moveCount).toBe(0);
  await nonWinningStep(guest);
  await expect.poll(() => state().moveCount).toBe(1);
  expect(state().robots).not.toEqual(initial.robots);
  await giveUp(guest);
  await expect(game(host)).toContainText("再宣言ラウンド");
  expect(state().robots).toEqual(initial.robots);
  expect(state().steps).toEqual([]);
  expect(state().chips).toEqual(initial.chips);
  await expect(host.getByRole("region", { name: "ゲームログ" })).toContainText("ギブアップ");
});

test("小画面・縦横と拡大の切替でも盤面と操作を維持し、プレイヤータブの裏で動かさない", async ({ duel }) => {
  const { host, guest, state } = duel;
  await begin(duel);
  await field(guest).fill("14");
  await button(guest, "ゲームを拡大").tap();
  await expect(guest.getByRole("banner")).not.toBeVisible();
  await expect(field(guest)).toHaveValue("14");
  await button(guest, "通常表示に戻す").tap();
  await bid(guest, 14);
  await button(host, "今回はパス").click();
  await expect(guest.getByText("あなたの番！")).toBeVisible();
  await button(guest, "銀ロボットを選択").tap();
  const silver = button(guest, "銀ロボットを選択");
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [640, 800], [768, 1024], [844, 390], [1280, 720]]) {
    await guest.setViewportSize({ width, height });
    await expect(silver).toHaveAttribute("aria-pressed", "true");
    await expect(guest.locator(".hr-plane")).toBeInViewport({ ratio: 0.99 });
    await expect(guest.getByRole("img", { name: /^中央の目的地チップ/ })).toBeInViewport({ ratio: 0.99 });
    await expect(button(guest, "ギブアップ")).toBeInViewport({ ratio: 0.99 });
    await expect(guest.getByRole("group", { name: "移動方向" })).toBeInViewport({ ratio: 0.99 });
    const bounds = await guest.locator(".hr-plane").boundingBox();
    expect(bounds!.width).toBeGreaterThanOrEqual(width === 320 ? 180 : height < 500 ? 220 : Math.min(288, width * 0.75));
    expect(Math.abs(bounds!.width - bounds!.height)).toBeLessThan(1);
  }
  await guest.setViewportSize({ width: 375, height: 667 });
  await button(guest, /^プレイヤー$/).tap();
  await expect(game(guest)).toBeHidden();
  await guest.keyboard.press("ArrowRight");
  await guest.keyboard.press("ArrowLeft");
  await guest.setViewportSize({ width: 1280, height: 720 });
  await button(guest, "ゲームを拡大").tap();
  await guest.setViewportSize({ width: 375, height: 667 });
  await expect(game(guest)).toBeVisible();
  await button(guest, "通常表示に戻す").tap();
  await expect(game(guest)).toBeVisible();
  await expect(silver).toHaveAttribute("aria-pressed", "true");
  expect(state().moveCount).toBe(0);
});

async function pauseConnection(guest: Page, ready: Locator) {
  let disconnect!: () => Promise<void>;
  let resume!: () => void;
  const paused = new Promise<void>((resolve) => { resume = resolve; });
  let retry = false;
  await guest.routeWebSocket(/\/rooms\/[^/]+\/ws/, async (ws) => {
    if (retry) await paused;
    const server = ws.connectToServer();
    disconnect = async () => {
      retry = true;
      await Promise.all([ws.close(), server.close()]);
    };
  });
  await guest.reload();
  await expect(ready).toBeVisible();
  await disconnect();
  await expect(guest.getByText("再接続中…")).toBeVisible();
  return resume;
}

test("通信が切れている間に解答へ進んでも、再接続時に自分の手番を復元する", async ({ duel }) => {
  const { host, guest } = duel;
  await begin(duel);
  await bid(guest, 6);
  const resume = await pauseConnection(guest, button(guest, "確定を取り消す"));
  await button(host, "今回はパス").click();
  await expect(game(host)).toContainText("Bob が解答中");
  resume();
  await expect(guest.getByText("あなたの番！")).toBeVisible({ timeout: 10_000 });
  await expect(button(guest, "ギブアップ")).toBeEnabled();
  await giveUp(guest);
  await expect(game(host)).toContainText("再宣言ラウンド");
});

test("通信中断中に前の人が移動してギブアップしても、交代理由と次の手番を復元する", async ({ duel }) => {
  const { host, guest, state } = duel;
  await begin(duel);
  await bid(guest, 6);
  await bid(host, 4);
  const resume = await pauseConnection(guest, game(guest).getByRole("heading", { name: /Alice.*解答中/ }));
  const robots = state().robots;
  await nonWinningStep(host);
  await expect.poll(() => state().moveCount).toBe(1);
  await giveUp(host);
  await expect(game(host)).toContainText("Bob が解答中");
  resume();
  await expect(guest.getByText("あなたの番！")).toBeVisible({ timeout: 10_000 });
  await expect(game(guest)).toContainText("Alice がギブアップ");
  await expect(game(guest).locator(".hr-moves strong")).toHaveText("6");
  expect(state().robots).toEqual(robots);
  await button(guest, /^プレイヤー$/).tap();
  const log = guest.getByRole("region", { name: "ゲームログ" });
  await expect(log).toContainText("ギブアップ");
  await expect(log).not.toContainText("手数切れ");
});

test("ブラウザーで戻ると対戦終了を警告する。退出後は1人で再戦待ちにならない", async ({ duel }) => {
  const { host, guest } = duel;
  await begin(duel);
  await bid(guest, 4);
  await button(host, "今回はパス").click();
  await expect(guest.getByText("あなたの番！")).toBeVisible();

  async function back(leave: boolean) {
    const pending = guest.waitForEvent("dialog");
    const goBack = guest.evaluate(() => history.back());
    const dialog = await pending;
    const message = dialog.message();
    if (leave) await dialog.accept();
    else await dialog.dismiss();
    await goBack;
    expect(message).toContain("全員の対戦が終了");
    expect(message).toContain("ギブアップ");
  }
  await back(false);
  await expect(button(guest, "ギブアップ")).toBeEnabled();
  await expect(game(host)).toContainText("Bob が解答中");
  await back(true);
  await expect(game(host)).toContainText("退出による対戦終了");
  await expect(game(host)).toContainText("このルームでは再戦できません");
  await expect(button(host, "再戦する")).toHaveCount(0);
  await expect(button(host, "最後の解答を見る")).toHaveCount(0);
  await host.reload();
  await expect(game(host)).toContainText("Bob");
  await button(host, "ロビーに戻る").click();
  await expect(host).toHaveURL(/\/$/);
});
