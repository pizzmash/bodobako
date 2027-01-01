import { expect, test } from "@playwright/test";
import { nanaDefinition, type RoomInfo, type WsClientMessage, type WsServerMessage } from "../../packages/shared/src/index.js";
import { createRoom, setupPlayer } from "../fixtures/room";

test("CPU未登録のゲームでは従来どおり人間の参加を待つ", async ({ page }) => {
  await setupPlayer(page, "ひなた");
  await createRoom(page, "ナナ");
  await expect(page.getByRole("button", { name: "CPUを追加" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ゲーム開始" })).toBeDisabled();
});

// CPU未導入の間も、サーバーから対応可否と席が届いたときの共通UIを検証する。
// 盤面は初期表示だけを借りる。手の選択・検証・予約はWorkerの専用ゲームで検査する。
test("CPU席の増減、プレイヤー欄、中断結果、再戦確認を操作できる", async ({ page }) => {
  let finish: () => void;
  const counts: number[] = [];
  await page.routeWebSocket(/\/rooms\/[^/]+\/ws\?/, (ws) => {
    const server = ws.connectToServer();
    const reply = (msg: WsServerMessage) => ws.send(JSON.stringify(msg));
    let room: RoomInfo;
    server.onMessage((raw) => {
      const msg = JSON.parse(String(raw)) as WsServerMessage;
      if (msg.type !== "room:updated") return ws.send(raw);
      room = { ...msg.room, maxCpuSeats: 4 };
      reply({ type: "room:updated", room });
    });
    ws.onMessage((raw) => {
      const msg = JSON.parse(String(raw)) as WsClientMessage;
      if (msg.type === "room:set-cpu-count") {
        counts.push(msg.count);
        room.players = [room.players[0], ...Array.from({ length: msg.count }, (_, i) => ({
          id: `cpu-${i}`, name: `CPU ${i + 1}`, kind: "cpu" as const,
        }))];
        reply({ type: "room:updated", room });
      } else if (msg.type === "game:start") {
        const state = nanaDefinition.createInitialState(room.players.map(p => p.id));
        reply({ type: "room:updated", room: { ...room, status: "playing" } });
        reply({ type: "game:started", state: nanaDefinition.getPlayerView(state, room.hostId) });
      } else if (msg.type === "game:rematch-request") {
        reply({ type: "game:rematch-updated", playerIds: room.players.map(p => p.id) });
      } else {
        server.send(raw);
      }
    });
    finish = () => {
      reply({ type: "room:updated", room: { ...room, status: "finished" } });
      reply({ type: "game:ended", result: { aborted: "cpu", ranking: null, reason: "CPUが手を選べなかったため、対戦を終了しました。" } });
      reply({ type: "game:rematch-updated", playerIds: room.players.slice(1).map(p => p.id) });
    };
  });

  await setupPlayer(page, "ひらがなながいなまえ");
  await createRoom(page, "ナナ");
  const add = page.getByRole("button", { name: "CPUを追加" });
  const remove = page.getByRole("button", { name: "CPUを外す" });
  const start = page.getByRole("button", { name: "ゲーム開始" });
  const robots = page.getByRole("img", { name: "CPU", exact: true });
  await expect(remove).toBeDisabled();
  await expect(start).toBeDisabled();
  await add.focus();
  await page.keyboard.press("Space");
  await expect(start).toBeEnabled();
  await remove.click();
  await expect(start).toBeDisabled();
  for (let i = 1; i <= 4; i++) {
    await add.click();
    await expect(robots).toHaveCount(i);
  }
  await expect(add).toBeDisabled();
  expect(counts).toEqual([1, 0, 1, 2, 3, 4]);
  for (const [width, height] of [[320, 568], [520, 320], [639, 844], [640, 844], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const dialog = page.getByRole("dialog", { name: "ナナの待機室" });
    await expect.poll(() => dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(start).toBeInViewport({ ratio: 1 });
    for (const button of [add, remove]) {
      const size = await button.boundingBox();
      expect(size?.width).toBeGreaterThanOrEqual(44);
      expect(size?.height).toBeGreaterThanOrEqual(44);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await start.click();
  await page.getByRole("button", { name: "プレイヤー", exact: true }).click();
  await expect(robots).toHaveCount(4);
  await expect(page.getByRole("button", { name: /CPU .*の情報を表示/ })).toHaveCount(0);
  finish!();
  await expect(page.getByText("CPUが手を選べなかったため、対戦を終了しました。")).toBeVisible();
  await expect(page.getByText("引き分けです")).toHaveCount(0);
  await page.getByRole("button", { name: "再戦する" }).click();
  const confirmation = page.getByRole("dialog", { name: "再戦希望者 (5人)" });
  await expect(confirmation.getByRole("img", { name: "CPU" })).toHaveCount(4);
  await confirmation.getByRole("button", { name: "このメンバーで再戦" }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(page.getByText("CPUが手を選べなかったため、対戦を終了しました。")).toHaveCount(0);
});
