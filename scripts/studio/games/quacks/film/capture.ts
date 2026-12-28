import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { digest } from "../../../core/digest.js";
import { createLab } from "../../../core/film/lab.js";
import { game, q } from "../game.js";
import type { Match } from "../match.js";

export interface Frame {
  at: number;
  seat: number;
}
export const code = ({ at, seat }: Frame) => at + "-" + seat;
export type Library = { files: Record<string, string>; centers: [number, number][] };
const home = "scripts/studio/games/quacks/film/";
const source = "packages/client/src/games/quacks/";
const version = () =>
  digest(
    [
      ...readdirSync(source)
        .sort()
        .map((k) => source + k),
      home + "capture.ts",
      home + "stage.jsx",
    ].map((k) => readFileSync(k, "utf8")),
  );
export async function capture(m: Match, requests: Frame[], folder: string): Promise<Library> {
  const files: Record<string, string> = {};
  if (!requests.length) return { files, centers: [] };
  const dir = folder + "/ui",
    build = version();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const centersPath = dir + "/" + build + "-centers.json";
  const pending = new Map<string, q.Seat>();
  for (const r of requests) {
    const state = m.positions[r.at],
      id = m.table.ids[r.seat];
    const seat = game.getPlayerView(state, id).seats.find((p) => p.id === id);
    if (!seat) throw Error("鍋の持ち主を指定してください");
    const file = dir + "/" + digest([build, seat]).slice(0, 32) + ".png";
    files[code(r)] = file;
    if (!existsSync(file)) pending.set(file, seat);
  }
  if (!pending.size && existsSync(centersPath))
    return { files, centers: JSON.parse(readFileSync(centersPath, "utf8")) };
  const server = await createLab([
    {
      name: "quacks-pot",
      enforce: "pre",
      load(id) {
        if (id === resolve("packages/client/src/main.tsx")) return readFileSync(home + "stage.jsx", "utf8");
      },
    },
  ]);
  try {
    await server.listen();
    const origin = new URL(server.resolvedUrls!.local[0]).origin;
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({
        viewport: { width: 1160, height: 1040 },
        deviceScaleFactor: 2,
        locale: "ja-JP",
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => {
        errors.push(e.message);
        console.error("鍋の描画", e.message.slice(0, 150));
      });
      page.setDefaultTimeout(20000);
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      await page.goto(origin);
      await page.waitForFunction(() => "trackCenters" in window);
      const centers = await page.evaluate(
        () => (window as unknown as { trackCenters: [number, number][] }).trackCenters,
      );
      if (centers.length !== 54) throw Error("鍋の寸法を確認してください");
      writeFileSync(centersPath, JSON.stringify(centers));
      let tick = 0;
      for (const [file, seat] of pending) {
        await page.evaluate((arg) => (window as unknown as { showPot: (p: unknown) => void }).showPot(arg), {
          seat,
          tick: ++tick,
        });
        const target = page.locator('[data-tick="' + tick + '"] .qs-pot');
        const label = await target.getAttribute("aria-label");
        if (
          label !==
          q.seatLetter(seat.index) +
            "席の鍋　白合計" +
            seat.white +
            "・上限" +
            seat.limit +
            "・末尾" +
            q.end(seat) +
            "・判定" +
            q.result(seat).pos
        )
          throw Error("鍋と対戦記録が一致しません");
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        const tmp = file + ".writing.png";
        await target.screenshot({ path: tmp, animations: "disabled", omitBackground: true });
        if (errors.length) throw Error("鍋の描画に失敗しました");
        renameSync(tmp, file);
        if (tick % 10 === 0) console.log("鍋", tick, "/", pending.size);
      }
      return { files, centers };
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}
