import { test, type Page, type WebSocketRoute } from "@playwright/test";
import { writeFile } from "node:fs/promises";

interface RoomEvent {
  time: number;
  seat: string;
  event: string;
  type?: string;
  game?: string;
  revision?: number;
}

/** 失敗時に各席の対戦 ID・更新番号を1本の時系列で確認する。通信本文は保存しない。 */
export const networkTest = test.extend<{
  network: { seat(label: string): Promise<Page>; events: RoomEvent[] };
}>({
  network: async ({ browser }, runTest, info) => {
    const pages: Page[] = [];
    const events: RoomEvent[] = [];
    const seat = async (label: string) => {
      const page = await browser.newPage();
      pages.push(page);
      await page.addInitScript(() => localStorage.setItem("bodobako:debug", "1"));
      page.on("console", message => {
        const prefix = "[room] ";
        if (message.type() !== "debug" || !message.text().startsWith(prefix)) return;
        const { time, event, type, game, revision } = JSON.parse(message.text().slice(prefix.length));
        events.push({ time, seat: label, event, type, game, revision });
      });
      return page;
    };
    try {
      await runTest({ seat, events });
    } finally {
      if (info.status !== info.expectedStatus) {
        const lines = events.sort((a, b) => a.time - b.time).map(event => JSON.stringify(event));
        await writeFile(info.outputPath("room-events.jsonl"), lines.join("\n") + "\n");
      }
      await Promise.all(pages.map(page => page.close()));
    }
  },
});

/** Vite の HMR を維持したまま、対戦ソケットだけを実際に切断する。 */
export async function controlConnection(page: Page) {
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
