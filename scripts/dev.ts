import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { checkPorts, ports } from "./ports.js";

const e2e = process.argv.includes("--e2e");
const config = ports(e2e);
const children = new Set<ChildProcess>();
let stopping = false;
let storage: string | undefined;

function stop(code: number) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (process.platform === "win32" || !child.pid) child.kill("SIGTERM");
    else {
      // Wrangler はさらに workerd を起動する。配下のプロセスも一緒に停止する。
      try { process.kill(-child.pid, "SIGTERM"); }
      catch (err) { if ((err as NodeJS.ErrnoException).code !== "ESRCH") throw err; }
    }
  }
}

// npm のシェルを介さず各 workspace のロック済み CLI を直接起動する。
function run(workspace: string, bin: string, args: string[], env = {}, once = false) {
  const cwd = resolve("packages", workspace);
  const require = createRequire(join(cwd, "package.json"));
  const file = require.resolve(`${bin}/package.json`);
  const cli = resolve(dirname(file), require(file).bin[bin]);
  const child = spawn(process.execPath, [cli, ...args], {
    detached: process.platform !== "win32",
    cwd, env: { ...process.env, ...env }, stdio: ["ignore", "inherit", "inherit"],
  });
  children.add(child);
  child.once("error", (err) => { console.error(err); stop(1); });
  child.once("exit", (code) => {
    children.delete(child);
    if (!stopping && (!once || code !== 0)) {
      console.error(`${bin} が終了しました`);
      stop(code || 1);
    }
  });
  return child;
}

async function main() {
  const { clientURL, client, apiURL, worker, inspector } = config;
  const viteArgs = ["--host", "127.0.0.1", "--port", String(client), "--strictPort"];
  const guest = { VITE_FIREBASE_API_KEY: "", VITE_BMC_USERNAME: "" };
  if (process.argv.includes("--lab")) {
    console.log(`Game Lab ${clientURL}/__dev/games`);
    run("client", "vite", viteArgs, { ...guest, VITE_API_URL: "", BODOBAKO_LAB: "1" });
    return;
  }
  await checkPorts(config);
  console.log(`Client ${clientURL}   Worker ${apiURL}   Inspector ${inspector}`);
  if (!e2e) console.log(`Game Lab ${clientURL}/__dev/games`);
  if (e2e) storage = mkdtempSync(join(tmpdir(), "bodobako-e2e-"));

  const persistence = storage ? ["--persist-to", storage] : [];
  // 同名 Worker の停止で別プロセスの heartbeat 用ファイルが消えないようにする。
  const workerEnv = {
    WRANGLER_REGISTRY_PATH: join(storage ?? resolve("packages/worker/.wrangler"), "registry", String(worker)),
  };
  const migration = run("worker", "wrangler", [
    "d1", "migrations", "apply", "USER_DB", "--local", ...persistence,
  ], workerEnv, true);
  await new Promise<void>((done) => migration.once("close", () => done()));
  if (stopping) return;

  run("worker", "wrangler", [
    "dev", "--local", "--ip", "127.0.0.1", "--port", String(worker),
    // Wrangler 3 の dev は CLI の --alias を適用しない。ビルド前でも shared の変更を監視する。
    "--tsconfig", "tsconfig.dev.json",
    "--inspector-port", String(inspector), "--log-level", "warn",
    ...persistence,
  ], workerEnv);
  // Playwright が Vite に到達した時点で Worker も使えることを保証する。
  const deadline = Date.now() + 45_000;
  while (!stopping) {
    const response = await fetch(`${apiURL}/health`, { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (response?.ok) break;
    if (Date.now() >= deadline) throw new Error("Worker の起動がタイムアウトしました");
    await sleep(150);
  }
  if (!stopping) run("client", "vite", viteArgs, {
    VITE_API_URL: apiURL,
    ...(e2e ? { ...guest, BODOBAKO_E2E: "1" } : {}),
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("exit", () => { if (storage) rmSync(storage, { recursive: true, force: true }); });
main().catch((error) => { console.error(error); stop(1); });
