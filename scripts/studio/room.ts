import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { checkpoint, host, recover, tokenFor } from "./host.js";
import { createRecord, Match, verify, type Cast } from "./match.js";
import { packet } from "./packet.js";

async function main() {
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
    const record = createRecord(cast, version, model, effort);
    checkpoint(path, key, record);
    return new Match(record);
  }

  const match = op === "new" ? create() : verify(recover(path, key));
  if (op === "export") {
    if (match.stage !== "done") throw Error("感想戦の完了後に書き出せます");
    writeFileSync(folder + "/record.json", JSON.stringify(match.record), { mode: 0o600, flag: "wx" });
    console.log("非公開の収録データを書き出しました");
    return;
  }
  let previous = 0;
  function status() {
    if (previous === match.turn) return;
    previous = match.turn;
    const b = match.state.board;
    console.log(JSON.stringify({ turn: previous, stage: match.stage, day: b.day, phase: b.phase,
      active: b.seats.filter(p => !p.death).length, pending: match.waitingFor }));
  }
  const server = host(match, key, packet, () => { checkpoint(path, key, match.record); status(); });
  server.listen(Number(portText), "127.0.0.1", () => {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error("ポートを確定できません");
    // 一度だけ進行役の端末に表示。制作物やプレイヤー別の表示に含めない。
    console.log(JSON.stringify({ port: addr.port, recovery: key.toString("base64url"),
      seats: Object.fromEntries(Object.keys(match.record.cast).map(id => [id, tokenFor(key, id)])) }));
    status();
  });
  process.on("SIGUSR1", () => { previous = 0; status(); });
}

main().catch(e => { console.error(e instanceof SyntaxError ? "入力の形式を確認してください" : e.message); process.exitCode = 1; });
