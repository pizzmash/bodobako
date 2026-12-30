// 席専用の端末。鍵は echo を切った標準入力から受け取り、ファイルには残さない。
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { closeSync, readFileSync } from "node:fs";

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port <= 0 || port > 65535) throw Error("卓のポート番号を指定してください");
const lines = createInterface({ input: process.stdin, terminal: false });
const reader = lines[Symbol.asyncIterator]();
const interrupted = e => e.name === "TypeError" || e.name === "TimeoutError";

async function read() {
  const { value, done } = await reader.next();
  if (done) process.exit(0);
  return value.trim();
}
// 独立した端末間では一度限りのパイプから受け取れる。番号をシェル引数やファイルに残さない。
async function invitation() {
  if (process.argv[3] === "--invite-fd") {
    try { return readFileSync(3, "utf8").trim(); }
    finally { closeSync(3); }
  }
  console.log("席の受け取り番号を送信してください");
  return read();
}
let token = await invitation();
async function post(route, data) {
  const res = await fetch(`http://127.0.0.1:${port}/${route}`, {
    method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(data), signal: AbortSignal.timeout(35000),
  });
  if (res.status === 403) throw Error("席の受け取り番号が違います");
  if (res.status >= 500) throw Error("卓が停止しました");
  const reply = await res.json();
  if (!res.ok) console.log(reply.error ?? "入力エラー");
  return reply;
}

try {
  token = (await post("join", {})).token;
  if (!token) throw Error("受け取り番号を再発行してください");
  while (true) {
    let packet;
    try {
      packet = await post("next", {});
    } catch (e) {
      if (!interrupted(e)) throw e;
      await delay(2500);
      continue;
    }
    if (packet.wait) continue;
    if (packet.error) break;
    if (packet.done) {
      console.log("完了。ありがとうございました。");
      break;
    }
    console.log(JSON.stringify(packet));
    while (true) {
      const line = await read();
      if (line === "?") break;
      let input;
      try { input = JSON.parse(line); } catch { console.log("JSONを1行で送信してください"); continue; }
      if (input?.turn !== packet.turn) { console.log("turn が違います", packet.turn); continue; }
      const { turn, ...decision } = input;
      try {
        const result = await post("decision", { turn, decision });
        if (result.accepted) break;
      } catch (e) {
        if (!interrupted(e)) throw e;
        // 応答前に保存済みかもしれない。席の未提出局面だけを取り直す。
        console.log("接続を確認中です。局面が再表示されるまで待ってください。");
        break;
      }
    }
  }
} finally {
  lines.close();
  process.stdin.pause();
}
