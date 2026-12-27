import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { chromium } from "@playwright/test";
import { digest } from "../../../core/digest.js";
import type { Replay } from "../replay.js";
import { ja, type Shot } from "./script.js";

// 編集後の撮影専用。Chromium 内で固定局面の供給元だけを置き換える。
// Game Lab の実物の React 盤面に、保存済みの View をひとつだけ渡す。
export async function captureBoards(replay: Replay, edit: Shot[], folder: string) {
  const shots = edit.filter(s => s.scene === "board");
  const frames = new Map<number, string>();
  if (!shots.length) return frames;
  const dir = folder + "/boards";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const files = ["Panorama.tsx", "hellapagos.css", "HellapagosBoard.tsx"]
    .map(f => "packages/client/src/games/hellapagos/" + f).concat("scripts/studio/games/hellapagos/film/board.ts");
  const version = digest(files.map(f => readFileSync(f, "utf8")));
  const players = replay.ids.map(id => ({ id, name: ja(id) }));
  const pending = new Map<string, { scene: unknown; view: unknown; counts: number[] }>();
  for (const shot of shots) {
    const event = replay.timeline[shot.event];
    const pos = replay.positions[event.position];
    const viewer = replay.ids[pos.state.board.leader];
    const view = pos.views[viewer];
    const b = view.board;
    if (b.outcome || view.peeks.length) throw Error("共有盤面を撮影できない局面です " + shot.event);
    const scene = { id: "initial", gameId: "hellapagos", playerIds: replay.ids, viewer, steps: [], seed: 0 };
    const path = dir + "/" + digest([version, players, view]).slice(0, 28) + ".png";
    frames.set(shot.event, path);
    if (!existsSync(path)) pending.set(path, { scene, view, counts: [b.water, b.food, b.wood, b.rafts] });
  }
  if (!pending.size) return frames;
  // 専用ローカルサーバーを起動し、外部フォント・認証・Worker への通信は無効にする。
  const client = resolve("packages/client");
  const fromClient = createRequire(client + "/package.json");
  const { createServer } = await import("vite");
  const tailwind = fromClient("tailwindcss");
  const config = (await import("../../../../../packages/client/tailwind.config.js")).default;
  const server = await createServer({
    root: client, mode: "studio", logLevel: "error",
    css: { postcss: { plugins: [
      tailwind({ ...config, content: [client + "/index.html", client + "/src/**/*.{js,ts,jsx,tsx}"] }),
      fromClient("autoprefixer")(),
    ] } },
    define: { "import.meta.env.BODOBAKO_OFFLINE_FONTS": "true", "import.meta.env.VITE_FIREBASE_API_KEY": '""',
      "import.meta.env.VITE_BMC_USERNAME": '""', "import.meta.env.VITE_API_URL": '""' },
    // Vite は port:0 を既定値 5173 に読み替える。専用の範囲から空きを選び、起動した URL だけを使う。
    server: { host: "127.0.0.1", port: 32590, strictPort: false, hmr: false,
      fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.studio/**"] } },
  });
  try {
    await server.listen();
    const origin = new URL(server.resolvedUrls!.local[0]).origin;
    const browser = await chromium.launch();
    try {
      for (const [file, { scene, view, counts }] of pending) {
        const page = await browser.newPage({ viewport: { width: 1040, height: 835 }, deviceScaleFactor: 2.5,
          locale: "ja-JP", reducedMotion: "no-preference", serviceWorkers: "block" });
        await page.route("**/*", route => {
          const url = new URL(route.request().url());
          if (url.origin !== origin) return route.abort();
          if (url.pathname !== "/src/dev/scenes.ts") return route.continue();
          return route.fulfill({ contentType: "application/javascript", body:
            "export const scenes=[" + JSON.stringify(scene) + "];" +
            "export const getPlayers=()=>" + JSON.stringify(players) + ";" +
            "export const playScene=()=>(" + JSON.stringify({ gameResult: null, status: "playing",
              gameState: { gameId: "hellapagos", state: view } }) + ");" });
        });
        await page.goto(origin + "/__dev/games/hellapagos/initial?board=1");
        await page.locator(".hp-stores").waitFor({ timeout: 20000 });
        await page.evaluate(async () => {
          await document.fonts.ready;
          // 無限アニメーションをキャンセルすると hp-lightning の不透明な下地だけが残る。
          // 通常の演出が終わった状態で、雨や稲光は開始時点をそのまま撮影する。
          for (const animation of document.getAnimations()) {
            const end = animation.effect?.getComputedTiming().endTime;
            if (typeof end !== "number") continue;
            animation.pause();
            animation.currentTime = Number.isFinite(end) ? end : 0;
          }
          const flash = document.querySelector(".hp-storm .hp-light");
          if (flash && +getComputedStyle(flash).opacity !== 0) throw Error("稲光が盤面に重なっています");
          const picture = document.querySelector(".hp-hero .hp-picture")!;
          const path = getComputedStyle(picture).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
          if (!path) throw Error("島の背景がありません");
          const image = new Image();
          image.src = path;
          await image.decode();
        });
        const actual = (await page.locator(".hp-stock b").allTextContents()).map(Number);
        if (actual.join() !== counts.join()) throw Error("画面の在庫が記録と一致しません");
        const hero = (await page.locator(".hp-hero").boundingBox())!;
        const stores = (await page.locator(".hp-stores").boundingBox())!;
        const clip = { ...hero, height: Math.ceil(stores.y + stores.height - hero.y + 14) };
        const tmp = file + ".tmp.png";
        await page.screenshot({ path: tmp, clip, animations: "allow" });
        await page.close();
        renameSync(tmp, file);
      }
    } finally { await browser.close(); }
  } finally { await server.close(); }
  return frames;
}
