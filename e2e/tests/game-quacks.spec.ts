import { expect, type Page } from "@playwright/test";
import { controlConnection, networkTest as test } from "../fixtures/network";
import { createRoom, joinRoom, setupPlayer } from "../fixtures/room";

const title = "クアックサルバー";
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const root = (page: Page) => page.locator(".qs-root");
const dialog = (page: Page) => page.locator(".qs-dialog:visible").last();
const begin = (page: Page) => button(page, "設定を確定して始める");
const scene = (page: Page, id: string, viewer = "a") => page.goto(`/__dev/games/quacks/${id}?board=1&viewer=${viewer}`);
const size = (page: Page, width: number, height: number) => page.setViewportSize({ width, height });

// 抽選や手番は固定せず、各画面の合法な選択だけを使う。第1〜8回は1枚で停止、第9回は最初から停止。
async function decide(page: Page) {
  const { action, decision } = await root(page).evaluate((el) => ({ ...el.dataset }));
  if (!decision) return;
  if (action === "signal") {
    const stop = await button(page, "ストップ").isEnabled();
    await button(page, stop ? "ストップ" : /^1枚引く/).click();
    await button(page, stop ? "ここで止める" : "引くで確定").click();
  } else if (action === "buy") {
    await button(page, "購入しない").click();
    await button(page, "購入せずに進む").click();
  } else {
    const pane = dialog(page);
    const direct = pane.locator(".qs-dialog-foot [data-choice]").first();
    if (await direct.count()) {
      await direct.click();
    } else {
      await pane.locator(".qs-option:enabled").first().click();
      await pane.locator(".qs-dialog-foot .qs-primary").click();
    }
  }
  await expect(root(page)).not.toHaveAttribute("data-decision", decision);
}

async function advanceTo(pages: Page[], target: "signal" | "finished") {
  for (let step = 0; step < 160; step++) {
    const states = await Promise.all(pages.map((p) => root(p).evaluate((el) => ({ ...el.dataset }))));
    if (states.every((s) => s.phase === target)) return;
    const active = pages.filter((_, i) => states[i].decision && states[i].phase !== target);
    if (active.length) await Promise.all(active.map(decide));
    else {
      // 同報の到着順が違っても、次の判断、または目標に到着するまで待つ。
      await expect
        .poll(async () =>
          (await Promise.all(pages.map((p) => root(p).evaluate((el) => ({ ...el.dataset }))))).map((s) => [
            s.phase,
            s.decision,
          ]),
        )
        .not.toEqual(states.map((s) => [s.phase, s.decision]));
    }
  }
  throw new Error("クアックサルバーで次の段階に進みません");
}

test("2席で全9回を進行。伏せた手を切断・再読込から復元し、結果の確認後に再戦", async ({ network }) => {
  test.setTimeout(120_000);
  const pages = await Promise.all(["host", "guest"].map(network.seat));
  const [host, guest] = pages;
  const connection = await controlConnection(host);
  await size(guest, 390, 844);
  await Promise.all(pages.map((p, i) => setupPlayer(p, ["あかね", "そうた"][i])));
  const code = await createRoom(host, title);
  await expect(host.getByRole("dialog").locator('img[src="/lobby/quacks.webp"]')).toBeVisible();
  await joinRoom(guest, code);
  await button(host, "ゲーム開始").click();
  await expect(begin(guest)).toHaveCount(0);
  await expect(guest.getByText("ホストが設定中")).toBeVisible();
  await button(guest, "先にルールを読む").click();
  await expect(dialog(guest)).toContainText("まずはこの3つ");
  await button(host, "全回同時公開").click();
  await begin(host).click();
  await Promise.all(pages.map((p) => expect(root(p)).toHaveAttribute("data-round", "1")));
  await expect(dialog(guest)).toContainText("全回同時公開");
  await dialog(guest).getByRole("button", { name: "閉じる" }).click();
  await advanceTo(pages, "signal");
  await expect(button(host, "ストップ")).toBeDisabled();
  await button(host, /^1枚引く/).click();
  await button(host, "引くで確定").click();
  await expect(host.locator(".qs-controls")).toContainText(/引く.*1 \/ 2/);
  await expect(guest.locator(".qs-opponents")).toContainText("選択済み");
  await connection.disconnect();
  await expect(host.getByText("再接続中・操作は保留中")).toBeVisible();
  await expect(guest.locator(".qs-opponents")).toContainText("再接続待ち");
  connection.restore();
  await expect(guest.locator(".qs-opponents")).toContainText("選択済み");
  await host.reload();
  await expect(host.locator(".qs-controls")).toContainText(/引く.*1 \/ 2/);
  await expect(button(host, /^1枚引く/)).toHaveCount(0);
  await advanceTo(pages, "finished");
  for (const p of pages) {
    await expect(p.locator(".qs-standings li")).toHaveCount(2);
    await expect(p.locator(".qs-results")).toContainText("最終順位");
    await expect(button(p, "ロビーに戻る")).toBeVisible();
  }
  const final = await host.locator(".qs-standings").textContent();
  await guest.reload();
  await expect(guest.locator(".qs-standings")).toHaveText(final!);
  await button(guest, "最終盤面").click();
  await button(guest, "履歴").click();
  await expect(dialog(guest).locator(".qs-links button")).toHaveCount(9);
  await button(guest, "第1回").click();
  await expect(dialog(guest)).toContainText("第1回の結果");
  await button(guest, "閉じる").click();
  await button(guest, "結果に戻る").click();
  await button(guest, "再戦を希望する").click();
  await button(host, "再戦する").click();
  await button(host, "このメンバーで再戦").click();
  await expect(begin(host)).toBeVisible();
  await expect(button(host, "通常")).toHaveAttribute("aria-pressed", "true");
  for (const p of pages) {
    await expect(root(p)).toHaveAttribute("data-round", "0");
    await expect(p.locator(".game-log-entry, .qs-results, .qs-dialog")).toHaveCount(0);
  }
});

test("4席同名でホストが退出。別タブの閲覧・未確定の設定を閉じて参加者を表示", async ({ network }) => {
  const pages = await Promise.all(["one", "two", "three", "four"].map(network.seat));
  const [host, guest, other] = pages;
  const name = "とても長い薬師の名前です";
  await size(guest, 320, 568);
  await Promise.all(pages.map((p) => setupPlayer(p, name)));
  const code = await createRoom(host, title);
  for (const p of pages.slice(1)) await joinRoom(p, code);
  await button(host, "ゲーム開始").click();
  await button(guest, "先にルールを読む").click();
  await button(guest, "プレイヤー").click();
  await expect(guest.locator("[data-game-sidebar]")).toBeInViewport();
  await button(other, "先にルールを読む").click();
  await button(host, "組み合わせ").click();
  host.once("dialog", (dialog) => dialog.accept());
  await host.goBack();
  for (const p of pages.slice(1)) {
    await expect(p.locator(".qs-results")).toContainText(/[A-D]席 .*さんが退出したため終了/);
    await expect(p.locator(".qs-dialog, .qs-standings li")).toHaveCount(0);
    await expect(p.locator(".qs-standings")).toContainText(name);
    await expect(button(p, "ロビーに戻る")).toBeVisible();
  }
});
test.describe("クアックサルバーの固定局面", () => {
  test.use({ hasTouch: true, contextOptions: { reducedMotion: "reduce" } });

  test("4席の補足とバースト表示は共通のプレイヤー欄のテーマに従う", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await size(page, 938, 909);
    await scene(page, "brew");
    const details = page.locator("[data-game-sidebar=quacks] .bb-seat-detail");
    await expect(details).toHaveText([/A席.*白6\/7/, /B席.*停止/, /C席.*調合中/, /D席.*バースト/]);
    const warning = details.last().getByText("バースト");
    await expect(warning).toHaveCSS("color", "rgb(255, 218, 145)");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(warning).toHaveCSS("color", "rgb(146, 64, 14)");
    await expect(page.locator(".qs-pot-button")).toHaveAccessibleName(/末尾15.*残り4枚/);
  });

  test("第4回の座標、席と本。縦横の切り替えで操作列を共通タブに重ねない", async ({ page }) => {
    await scene(page, "brew");
    const pot = page.locator(".qs-pot-button");
    await expect(pot).toHaveAccessibleName(/末尾15.*残り4枚/);
    await expect(page.locator(".qs-stats")).toContainText(/6 \/ 7.*評価 15.*累積 16点.*勝利 \+3.*2個\+1/);
    const positions = await pot
      .locator("[data-position]")
      .evaluateAll((nodes) => nodes.map((el) => [el.getAttribute("data-position"), el.getAttribute("transform")]));
    expect(positions).toEqual([
      ["5", "translate(620 439)"],
      ["7", "translate(582 636)"],
      ["8", "translate(684 709)"],
      ["11", "translate(1036 628)"],
      ["14", "translate(969 316)"],
      ["15", "translate(850 278)"],
    ]);
    await expect(pot.locator("[data-judgment]")).toHaveAttribute("data-judgment", "16");
    for (const [width, height, potWidth] of [
      [1440, 900, 567],
      [320, 568, 238],
      [390, 844, 374],
      [639, 844, 538],
      [640, 844, 344],
      [768, 1024, 472],
      [520, 320, 211],
      [568, 320, 211],
      [667, 375],
      [844, 390],
    ]) {
      await test.step(`${width}×${height}`, async () => {
        await size(page, width, height);
        const landscape = width >= 520 && width <= 1023 && height <= 540;
        const available = width - (landscape ? 60 : width < 640 ? 0 : 280);
        await expect.poll(() => root(page).evaluate((el) => el.clientWidth)).toBe(available);
        await expect
          .poll(() =>
            root(page).evaluate((el) => {
              const box = el.getBoundingClientRect();
              const table = el.querySelector<HTMLElement>(".qs-table")!;
              const nodes = table.querySelectorAll(".qs-top, .qs-pot-button, .qs-controls, .qs-draw button");
              return (
                Math.abs(table.clientHeight - box.height) < 1 &&
                document.documentElement.scrollWidth <= innerWidth &&
                [...nodes].every((n) => {
                  const rect = n.getBoundingClientRect();
                  return (
                    rect.top >= box.top - 1 &&
                    rect.left >= box.left - 1 &&
                    rect.right <= box.right + 1 &&
                    rect.bottom <= box.bottom + 1
                  );
                })
              );
            }),
          )
          .toBe(true);
        if (potWidth) await expect.poll(() => pot.evaluate((el) => el.clientWidth)).toBe(potWidth);
        await expect(page.locator(".qs-opponent")).toHaveCount(3);
        if (width !== 1440) await button(page, "本").tap();
        const books = page.locator(".qs-library:visible");
        await expect(books.locator("button")).toHaveCount(8);
        await books.getByRole("button", { name: /紫の本1/ }).tap();
        await expect(dialog(page)).toContainText("幽霊の吐息");
        await button(page, "自分の選択に戻る").tap();
        await page.locator(".qs-opponent").last().tap();
        await expect(dialog(page)).toContainText("みどり");
        await button(page, "自席に戻る").tap();
      });
    }
  });

  test("遊び方を調合中に検索。戻る操作と薬ビンの確認をキーボードで行う", async ({ page }) => {
    await size(page, 390, 844);
    await scene(page, "brew");
    const help = button(page, "遊び方");
    await help.press("Enter");
    const search = page.getByRole("searchbox", { name: "ルールを検索" });
    await expect(dialog(page)).toContainText("白はあと1まで安全");
    await search.fill("Ｆ２１");
    await expect(dialog(page)).toContainText("二度目の機会");
    await search.fill("べにてんぐたけ");
    const red = dialog(page).getByRole("button", { name: /赤の本1/ });
    await red.press("Space");
    await expect(dialog(page)).toContainText("3枚以上なら＋2歩");
    await page.keyboard.press("Escape");
    await expect(search).toHaveValue("べにてんぐたけ");
    await expect(red).toBeFocused();
    await button(page, "検索をクリア").press("Enter");
    await button(page, "白と薬ビン").press("Enter");
    await expect(dialog(page)).toContainText(/白1 → 計7安全.*白2 → 計8バースト/);
    await button(page, "自分の選択に戻る").press("Enter");
    await expect(help).toBeFocused();
    const bottle = button(page, "薬ビン");
    await bottle.press("Space");
    await expect(dialog(page)).toContainText("白合計 6 → 5");
    await page.keyboard.press("Escape");
    await expect(bottle).toBeFocused();
    await bottle.press("Enter");
    await button(page, "薬ビンを使う").press("Enter");
    await expect(bottle).toBeDisabled();
    await expect(button(page, /^1枚引く/)).toBeFocused();
    await expect(page.locator(".qs-pot-button")).toHaveAccessibleName(/末尾14.*残り5枚/);
    await expect(page.locator(".qs-feedback")).toContainText("白1　袋へ");
    await button(page, /^1枚引く/).tap();
    await expect(page.locator(".qs-feedback")).toContainText(/#\d+/);
    await expect(page.locator(".qs-pot-button")).toHaveAccessibleName(/残り4枚/);
  });

  test("鍋をスクロールしても拡大操作が図に隠れず、どのボタンも操作できる", async ({ page }) => {
    await size(page, 938, 909);
    await scene(page, "brew");
    await page.locator(".qs-pot-button").click();
    const panel = dialog(page).locator(".qs-dialog-body");
    const tools = panel.locator(".qs-zoom-controls");
    const frame = panel.locator(".qs-zoom-frame");
    for (const [width, height] of [
      [938, 909],
      [390, 844],
      [320, 568],
    ]) {
      await size(page, width, height);
      await expect(root(page)).toHaveClass(/qs-portrait/);
      // 鍋の上辺が固定操作列の後ろを通る位置。ボタン中心で実際にどの要素が入力を受け取るかを検査する。
      await panel.evaluate((el) => {
        const pot = el.querySelector(".qs-zoom-frame")!;
        el.scrollTop += pot.getBoundingClientRect().top - el.getBoundingClientRect().top + 16;
      });
      await expect
        .poll(() =>
          tools.locator("button").evaluateAll((nodes) =>
            nodes.every((node) => {
              const r = node.getBoundingClientRect();
              return node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }),
          ),
        )
        .toBe(true);
      await button(page, "拡大").click();
      await expect(tools).toContainText("1.5倍");
      await expect
        .poll(
          async () =>
            (await frame.boundingBox())!.y - (await tools.evaluate((el) => el.getBoundingClientRect().bottom)),
        )
        .toBeGreaterThanOrEqual(0);
      await button(page, "縮小").tap();
      await panel.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await button(page, "末尾へ").tap();
      await expect(tools).toContainText("2倍");
      await expect(frame).toBeInViewport({ ratio: 0.95 });
      await button(page, "番号").tap();
      await expect(frame.locator('[data-number="15"]')).toBeInViewport();
      await button(page, "全体").tap();
      await expect(tools).toContainText("1倍");
      await button(page, "番号").tap();
    }
  });

  test("番号を重ねた鍋を末尾に合わせ、横向きにしても同じ材料の位置を読める", async ({ page }) => {
    await size(page, 320, 568);
    await scene(page, "brew");
    await page.locator(".qs-pot-button").tap();
    await button(page, "番号").tap();
    await button(page, "末尾へ").tap();
    const last = page.locator('.qs-zoom-frame [data-number="15"]');
    for (const [w, h] of [
      [320, 568],
      [520, 320],
      [844, 390],
      [1440, 900],
    ]) {
      await size(page, w, h);
      await expect(last).toBeInViewport();
      await expect(last).toContainText("#15");
      await expect(dialog(page)).toContainText("2倍");
    }
    await button(page, "位置一覧").tap();
    await expect(page.locator(".qs-positions tr[data-current=true]")).toContainText(/#16153宝石判定マス/);
    await button(page, "拡大図").tap();
    await expect(last).toBeInViewport();
  });

  test("設定中は選んだ本の効果と価格が見える。試験管面で拡大・位置一覧を利用する", async ({ page }) => {
    await size(page, 320, 568);
    await scene(page, "initial");
    await button(page, "組み合わせ").tap();
    await page.getByRole("combobox", { name: "青の本" }).selectOption("3");
    await button(page, "青の効果").tap();
    await expect(dialog(page)).toContainText("青の本3");
    await expect(dialog(page)).toContainText("青4　価格 14");
    await button(page, "設定に戻る").tap();
    await expect(page.getByRole("combobox", { name: "青の本" })).toHaveValue("3");
    await scene(page, "tubes");
    await page.locator(".qs-pot-button").tap();
    for (let i = 0; i < 3; i++) await button(page, "拡大").tap();
    await button(page, "番号").tap();
    await size(page, 844, 390);
    await expect(dialog(page)).toContainText("3倍");
    await button(page, "末尾へ").tap();
    await button(page, "位置一覧").tap();
    await expect(page.locator(".qs-positions tbody tr")).toHaveCount(54);
    await expect(page.locator(".qs-positions tbody tr").last()).toContainText("#533515");
    await button(page, "閉じる").tap();
    await expect(button(page, "ストップ")).toBeDisabled();
  });
  test("購入中に材料の効果を開き、回転や選び直しを経ても注文を維持する", async ({ page }) => {
    await size(page, 520, 320);
    await scene(page, "buy");
    const purple = button(page, /^紫1 価格9/);
    const red = button(page, /^赤1 価格6/);
    await purple.tap();
    await expect(button(page, /^赤2 価格10/)).toBeDisabled();
    await button(page, /^選択中 1枚/).tap();
    await expect(dialog(page)).toContainText(/予算 15.*合計 9.*残り 6/);
    await button(page, "一覧に戻る").tap();
    await button(page, "紫の効果と在庫").tap();
    await expect(dialog(page)).toContainText("紫の本1");
    await button(page, "自分の選択に戻る").tap();
    await expect(purple).toHaveAttribute("aria-pressed", "true");
    await purple.tap();
    await red.tap();
    await expect(button(page, /^赤2 価格10/)).toHaveAccessibleName(/同色/);
    await purple.tap();
    await button(page, "盤面を見る").tap();
    await size(page, 390, 844);
    await button(page, "遊び方").tap();
    await expect(dialog(page)).toContainText("今回の予算は15");
    await button(page, "自分の得点の内訳").tap();
    await expect(dialog(page)).toContainText("購入前・予算 15");
    await button(page, "自分の選択に戻る").tap();
    await expect(dialog(page)).toContainText(/予算 15.*合計 15.*残り 0/);
    await button(page, "プレイヤー").tap();
    await button(page, "ゲーム").tap();
    await size(page, 1440, 900);
    await expect(page.locator(".qs-order")).toContainText("購入数　2 / 2");
    await expect.poll(() => page.locator(".qs-items").evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    await button(page, "2枚を購入").tap();
    await button(page, "戻る").tap();
    await button(page, "紫1を削除").tap();
    await button(page, "1枚を購入").tap();
    await expect(dialog(page)).toContainText("残り9は次の回に持ち越せません");
    await button(page, "購入を確定").tap();
    await expect(page.locator(".qs-shop")).toHaveCount(0);
  });

  test("候補5枚は本人だけ。5枚目を選び直し、横持ちでも確定できる", async ({ page }) => {
    await size(page, 568, 320);
    await scene(page, "extra", "b");
    await expect(root(page)).toHaveAttribute("data-phase", "after");
    await expect(page.locator(".qs-candidates")).toHaveCount(0);
    await page.locator(".qs-opponent").last().tap();
    await expect(dialog(page)).toContainText("確認中5枚");
    await scene(page, "extra");
    const options = page.locator(".qs-candidates .qs-option");
    await expect(options).toHaveCount(5);
    const use = button(page, "選んだ1枚を使う");
    await expect(use).toBeDisabled();
    await options.last().tap();
    await expect(use).toBeEnabled();
    await options.last().tap();
    await expect(use).toBeDisabled();
    await options.nth(2).tap();
    await expect(dialog(page)).toContainText("追加分はバーストしません");
    await size(page, 667, 375);
    await expect(options.nth(2)).toHaveAttribute("aria-pressed", "true");
    await use.tap();
    await expect(page.locator(".qs-stats")).toContainText("追加分は安全");
  });

  test("20文字の同名4席と文字200%。操作と履歴に到達できる", async ({ page }) => {
    await size(page, 320, 568);
    await scene(page, "names");
    await expect(root(page)).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "32px";
    });
    await expect(root(page)).toHaveClass(/qs-scroll/);
    await button(page, /^D席 .*の鍋/).tap();
    await expect(dialog(page)).toContainText("とても長い参加者名のプレイヤーです二十字");
    await button(page, "自席に戻る").tap();
    await button(page, "ストップ").tap();
    await button(page, "戻る").tap();
    await button(page, "遊び方").tap();
    await button(page, "履歴・各回の結果").tap();
    await button(page, "第1回").tap();
    await expect(dialog(page)).toContainText("第1回の結果");
    await expect.poll(() => root(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  });

  test("白8のやり直しとバーストを区別し、伏せたD・Eの選択を遊び方から再開する", async ({ page }) => {
    await size(page, 320, 568);
    await scene(page, "retry");
    await expect(dialog(page)).toContainText("4枚目・白 8 / 7");
    await button(page, "やり直す").tap();
    await expect(page.locator(".qs-flags")).toContainText("やり直し使用済み");
    await expect(page.locator(".qs-pot-button")).toHaveAccessibleName(/末尾0.*残り9枚/);
    await expect(button(page, "ストップ")).toBeDisabled();
    await scene(page, "burst");
    await button(page, "購入 9").tap();
    await dialog(page).getByRole("button", { name: "遊び方" }).tap();
    await expect(dialog(page)).toContainText("Dなら1点、Eなら予算9");
    await button(page, "自分の得点の内訳").tap();
    await expect(dialog(page)).toContainText("ルビー＋2");
    await button(page, "自分の選択に戻る").tap();
    await expect(button(page, "購入 9")).toHaveAttribute("aria-pressed", "true");
    await button(page, "この内容で確定").tap();
    await expect(page.locator(".qs-controls")).toContainText(/購入.*選択済み 1 \/ 4/);
  });

  test("赤の保留、配置の取り消しと一斉公開待ち", async ({ page }) => {
    await size(page, 390, 844);
    await scene(page, "reds");
    await page.locator(".qs-candidates .qs-option").tap();
    await expect(page.locator(".qs-red-plan")).toContainText("判定 #4");
    await button(page, "1枚戻す").tap();
    await expect(page.locator(".qs-red-plan")).toContainText("判定 #2");
    await page.locator(".qs-candidates .qs-option").tap();
    await button(page, "この順で確定").tap();
    await expect(page.locator(".qs-controls")).toContainText(/赤1枚 → #3.*公開待ち/);
    await expect(page.locator(".qs-pot-button")).toHaveAccessibleName(/末尾1/);
  });

  test("同じ位置の全員が2投。盤面や得点表から順と両方の出目を確認できる", async ({ page }) => {
    await size(page, 390, 844);
    await scene(page, "dice");
    await expect(dialog(page)).toContainText("A席 → B席 → C席 → D席");
    await button(page, "ダイスを振る").tap();
    await expect(dialog(page)).toContainText("2 / 2回目");
    if ((await root(page).getAttribute("data-action")) === "drop") await button(page, "進めない").tap();
    await button(page, "ダイスを振る").tap();
    if ((await root(page).getAttribute("data-action")) === "drop") await button(page, "進めない").tap();
    await expect(page.locator(".qs-controls")).toContainText("B席の番");
    await button(page, "得点").tap();
    await expect(dialog(page)).toContainText("の順で2投ずつ");
    await expect(dialog(page).locator(".qs-line").filter({ hasText: "A席　判定 #7" })).toContainText(
      /(点|ルビー|橙1|雫)・/,
    );
  });

  test("共同勝利と飛び順位、最終盤面と結果の往復", async ({ page }) => {
    await size(page, 320, 568);
    await scene(page, "finish", "d");
    await button(page, "ダイスを振る").tap();
    await expect(page.locator(".qs-standings li div > b:first-child")).toHaveText(["1位", "1位", "3位", "3位"]);
    await expect(page.locator(".qs-results")).toContainText("A・B 共同勝利");
    await button(page, "最終盤面").tap();
    await expect(root(page)).toHaveAttribute("data-round", "9");
    await size(page, 520, 320);
    await button(page, "結果に戻る").tap();
    await button(page, "再戦を希望する").scrollIntoViewIfNeeded();
    await expect(button(page, "ロビーに戻る")).toBeInViewport();
  });
});
