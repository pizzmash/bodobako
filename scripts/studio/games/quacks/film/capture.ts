import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { digest } from "../../../core/digest.js";
import { createLab } from "../../../core/film/lab.js";
import { game, q } from "../game.js";
import type { Match } from "../match.js";
import { pieces } from "./pieces.js";

export type Frame = { at: number; seat: number } | { at: number; board: true };
export const code = (r: Frame) => r.at + "-" + ("seat" in r ? r.seat : "score");
export type Point = [number, number];
export type Library = {
  files: Record<string, string>;
  centers: Point[];
  ladder: Point[];
  zeros: Point[];
  sheet: string;
};
type TableFrame =
  | { kind: "pot"; seat: q.Seat }
  | {
      kind: "score";
      view: { board: Pick<q.Board, "phase" | "round">; seats: Pick<q.Seat, "index" | "id" | "score">[] };
    }
  | ({ kind: "sheet" } & typeof pieces);
const home = "scripts/studio/games/quacks/film/";
const source = "packages/client/src/games/quacks/";
const version = () =>
  digest(
    [
      ...readdirSync(source)
        .sort()
        .map((k) => source + k),
      home + "capture.ts",
      home + "pieces.ts",
      home + "stage.jsx",
    ].map((k) => readFileSync(k, "utf8")),
  );

// 得点表に渡すのは得点・席・進行だけ。選択肢、通信、プレイヤー別の候補は撮影に使わない。
export function frameData(m: Match, r: Frame): TableFrame {
  const state = m.positions[r.at];
  if ("board" in r) {
    const { round, phase } = state.board;
    const seats = state.seats.map(({ index, score }) => ({ index, id: String(index), score }));
    return { kind: "score", view: { board: { round, phase }, seats } };
  }
  const id = m.table.ids[r.seat];
  const seat = game.getPlayerView(state, id).seats.find((p) => p.id === id);
  if (!seat) throw Error("鍋の持ち主を指定してください");
  return { kind: "pot", seat };
}

export async function capture(m: Match, requests: Frame[], folder: string): Promise<Library> {
  const dir = folder + "/ui",
    build = version();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const centersPath = dir + "/" + build + "-map.json";
  const sheet = dir + "/" + build + "-pieces.png";
  const files: Record<string, string> = {};
  const pending = new Map<string, TableFrame>();
  if (!existsSync(sheet)) pending.set(sheet, { kind: "sheet", ...pieces });
  for (const r of requests) {
    if (files[code(r)]) continue;
    const data = frameData(m, r);
    const file = dir + "/" + digest([build, data]).slice(0, 32) + ".png";
    files[code(r)] = file;
    if (!existsSync(file)) pending.set(file, data);
  }
  if (!pending.size && existsSync(centersPath))
    return { files, sheet, ...JSON.parse(readFileSync(centersPath, "utf8")) };
  const server = await createLab([
    {
      name: "quacks-table",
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
        viewport: { width: 1510, height: 1460 },
        deviceScaleFactor: 2,
        locale: "ja-JP",
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => {
        errors.push(e.message);
        console.error("盤面の描画", e.message.slice(0, 150));
      });
      page.setDefaultTimeout(20000);
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      await page.goto(origin);
      await page.waitForFunction(() => "trackCenters" in window);
      const centers = await page.evaluate(() => (window as unknown as { trackCenters: Point[] }).trackCenters);
      if (centers.length !== 54) throw Error("鍋の寸法を確認してください");
      let tick = 0;
      const show = async (scene: TableFrame) => {
        await page.evaluate((arg) => (window as unknown as { showTable: (p: unknown) => void }).showTable(arg), {
          scene,
          tick: ++tick,
        });
        const cl = scene.kind === "score" ? ".qs-scores" : scene.kind === "sheet" ? ".sheet" : ".qs-pot";
        const target = page.locator('[data-tick="' + tick + '"] ' + cl);
        await target.waitFor();
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        return target;
      };
      // 得点列の表示位置をゲームの SVG から求める。しっぽの本数は shared で別途検算する。
      const track = await show(frameData(m, { at: 1, board: true }));
      const { ladder, zeros } = await track.evaluate((svg) => {
        const grid: Point[] = [[0, 0]];
        for (const rect of svg.querySelectorAll<SVGRectElement>(":scope > g > rect[width='86'][height='74']")) {
          const node = rect.parentElement as unknown as SVGGElement;
          const label = Number(node.querySelector("text")?.textContent);
          const t = node.transform.baseVal.consolidate()!.matrix;
          grid[label] = [t.e, t.f];
        }
        const zeros: Point[] = [];
        for (const rect of svg.querySelectorAll<SVGRectElement>(":scope > g > rect[width='116'][height='116']")) {
          const t = (rect.parentElement as unknown as SVGGElement).transform.baseVal.consolidate()!.matrix;
          zeros.push([t.e, t.f]);
        }
        return { ladder: grid, zeros };
      });
      if (zeros.length !== 4 || ladder.length !== 51 || Array.from(ladder).some((p) => !p))
        throw Error("得点表の座標を確認してください");
      writeFileSync(centersPath, JSON.stringify({ centers, ladder, zeros }));
      for (const [file, data] of pending) {
        const target = await show(data);
        const label = await target.getAttribute("aria-label");
        if (data.kind === "pot") {
          const { seat } = data;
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
        } else if (data.kind === "score" && label !== "得点表とラウンド表") throw Error("得点表を確認してください");
        else if (data.kind === "sheet" && (await target.locator("[data-piece]").count()) !== pieces.keys.length)
          throw Error("材料を確認してください");
        const tmp = file + ".writing.png";
        await target.screenshot({ path: tmp, animations: "disabled", omitBackground: true });
        if (errors.length) throw Error("盤面の描画に失敗しました");
        renameSync(tmp, file);
        if ((tick - 1) % 10 === 0) console.log("盤面", tick - 1, "/", pending.size);
      }
      return { files, centers, ladder, zeros, sheet };
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}
