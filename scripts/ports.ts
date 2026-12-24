import { hash } from "node:crypto";
import { statSync } from "node:fs";
import { createServer } from "node:net";

// 同じ checkout なら再起動しても同じ origin。E2E は手動対戦と必ず別系統にする。
export function ports(e2e = false) {
  const linked = statSync(".git", { throwIfNoEntry: false })?.isFile();
  const id = parseInt(hash("sha256", process.cwd()).slice(0, 8), 16) % 3200;
  const base = (e2e ? 21000 : 11000) + id * 3;
  const port = (key: string, index: number, main: number) => {
    const name = `BODOBAKO_${e2e ? "E2E_" : ""}${key}_PORT`;
    const value = Number(process.env[name] ?? (linked || e2e ? base + index : main));
    if (!Number.isInteger(value) || value < 1024 || value > 65535) {
      throw new Error(`${name} は 1024〜65535 の整数で指定してください`);
    }
    return value;
  };
  const client = port("CLIENT", 0, 5173);
  const worker = port("WORKER", 1, 8787);
  const inspector = port("INSPECTOR", 2, 9229);
  if (new Set([client, worker, inspector]).size < 3) throw new Error("ポート指定が重複しています");
  return { client, worker, inspector, clientURL: `http://127.0.0.1:${client}`, apiURL: `http://127.0.0.1:${worker}` };
}

export async function checkPorts({ client, worker, inspector }: ReturnType<typeof ports>) {
  for (const port of [client, worker, inspector]) {
    await new Promise<void>((resolve, reject) => {
      const server = createServer();
      server.on("error", () => reject(new Error(`127.0.0.1:${port} を使用できません。docs/development.md のポート設定を確認してください。`)));
      server.listen(port, "127.0.0.1", () => server.close(() => resolve()));
    });
  }
}
