import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import { createInterface } from "node:readline/promises";
import { checkpoint, host, invitations, recover, type TableSession } from "./host.js";

export type Cast = Record<string, { name: string; profile: string }>;

interface RoomRecord { cast: Cast }
interface RoomSession<R> extends TableSession { record: R; turn: number }

export interface RoomGame<R extends RoomRecord, M extends RoomSession<R>> {
  create(cast: Cast, version: string, model: string, effort: string): M;
  verify(record: R): M;
  packet(match: M, id: string): unknown;
  status(match: M): Record<string, string | number>;
}

export async function runRoom<R extends RoomRecord, M extends RoomSession<R>>(
  game: RoomGame<R, M>,
) {
  const [op, name, portText = "0"] = process.argv.slice(2);
  if (!["new", "resume", "export"].includes(op) || !/^[a-zA-Z0-9_-]+$/.test(name ?? ""))
    throw Error("使い方 npm run studio -- new|resume|export 収録名 [ポート]");
  const folder = ".studio/" + name;
  const path = folder + "/table.bin";
  const tty = createInterface({ input: process.stdin, terminal: false });
  console.log(op === "new" ? "配役とモデル設定をJSONで1行" : "復旧鍵を1行");
  const line = await tty.question("");
  tty.close();
  process.stdin.pause();
  const key = op === "new" ? randomBytes(32) : Buffer.from(line.trim(), "base64url");

  function create() {
    const { cast, model, effort } = JSON.parse(line) as { cast: Cast; model: string; effort: string };
    if (!model || !effort || !cast || Object.values(cast).some(p => !p.name || !p.profile))
      throw Error("cast、model、effort が必要です");
    const version = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    mkdirSync(".studio", { recursive: true, mode: 0o700 });
    mkdirSync(folder, { mode: 0o700 });
    const match = game.create(cast, version, model, effort);
    checkpoint(path, key, match.record);
    return match;
  }

  if (op === "export") {
    const match = game.verify(recover<R>(path, key));
    if (match.stage !== "done") throw Error("感想戦の完了後に書き出せます");
    writeFileSync(folder + "/record.json", JSON.stringify(match.record), { mode: 0o600, flag: "wx" });
    console.log("非公開の収録データを書き出しました");
    return;
  }
  // ポートを確保してから初回の抽選を行い、起動失敗で鍵を失わないようにする。
  const server = createServer();
  server.listen(Number(portText), "127.0.0.1");
  await once(server, "listening");
  let match: M;
  try {
    match = op === "new" ? create() : game.verify(recover<R>(path, key));
  } catch (error) {
    server.close();
    throw error;
  }
  let previous = 0;
  function status() {
    if (previous === match.turn) return;
    previous = match.turn;
    console.log(JSON.stringify({ turn: previous, stage: match.stage, ...game.status(match), pending: match.waitingFor }));
  }
  const invites = invitations(Object.keys(match.record.cast));
  const codes = () => Object.fromEntries([...invites].map(([code, id]) => [id, code]));
  host(match, key, game.packet, () => { checkpoint(path, key, match.record); status(); }, invites, server);
  {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error("ポートを確定できません");
    // 一度だけ進行役の端末に表示。制作物やプレイヤー別の表示に含めない。
    console.log(JSON.stringify({ pid: process.pid, port: addr.port, recovery: key.toString("base64url"),
      seats: codes() }));
    status();
  }
  process.on("SIGUSR2", () => {
    invites.clear();
    for (const [code, id] of invitations(match.table.ids)) invites.set(code, id);
    console.log(JSON.stringify({ seats: codes() }));
  });
  process.on("SIGUSR1", () => { previous = 0; status(); });
}
