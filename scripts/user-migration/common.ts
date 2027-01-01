import { existsSync, lstatSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

// ログに出すのは自分で用意した固定文と集計値だけ。API・SQL・ファイルの例外本文は出さない。
export class MigrationError extends Error {}

export function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new MigrationError(reason);
}

export function privateDirectory(path: string) {
  check(isAbsolute(path), "保存先には絶対パスを指定してください");
  const dir = realpathSync(path);
  const stat = lstatSync(dir);
  check(stat.isDirectory() && !(stat.mode & 0o077), "専用ディレクトリの権限を 700 にしてください");
  for (let parent = dir; ; parent = dirname(parent)) {
    check(!existsSync(join(parent, ".git")), "Git 管理下は保存先に使えません");
    if (parent === dirname(parent)) return dir;
  }
}

export type RequestApi = (route: string, body?: object) => Promise<Response>;

export function cloudflare(account: string, token: string): RequestApi {
  check(/^[a-f0-9]{32}$/i.test(account) && token, "Cloudflare の環境変数を確認してください");
  let next = 0;
  return async (route, body) => {
    // アカウント全体の API 制限 (1,200 / 5分) に余裕を持たせて直列実行。
    if (next > Date.now()) await delay(next - Date.now());
    next = Date.now() + 350;
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/${route}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    check(res.status === 200, `Cloudflare API が失敗しました (HTTP ${res.status})。権限・制限・通信を確認してください`);
    return res;
  };
}
