import type { Page, WebSocketRoute } from "@playwright/test";

/** Vite の HMR を維持したまま、対戦ソケットだけを実際に切断する。 */
export async function controlConnection(page: Page) {
  // 失敗時の Playwright trace から、送受信と状態適用を時系列で確認できる。
  await page.addInitScript(() => localStorage.setItem("bodobako:debug", "1"));
  let active: WebSocketRoute | undefined;
  let resume: (() => void) | undefined;
  let paused: Promise<void> | undefined;
  await page.routeWebSocket(/\/rooms\/[^/]+\/ws\?/, async (ws) => {
    if (paused) await paused;
    active = ws;
    ws.connectToServer();
  });
  return {
    async disconnect() {
      if (!active || paused) throw new Error("切断できる対戦接続がありません");
      paused = new Promise<void>((resolve) => { resume = resolve; });
      await active.close();
      active = undefined;
    },
    restore() {
      resume?.();
      paused = undefined;
    },
  };
}
