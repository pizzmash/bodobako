import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Miniflare } from "miniflare";
import { check, cloudflare, MigrationError, privateDirectory } from "./common.js";
import { buildPlan, type Plan } from "./plan.js";
import { backup, checkSource, openBase, openSnapshot } from "./snapshot.js";
import { localQuery, remoteQuery, transfer, verify, type Query } from "./target.js";

const configPath = fileURLToPath(new URL("../../packages/worker/wrangler.toml", import.meta.url));
const usage = "引数を確認してください。手順は docs/user-migration.md にあります";

function options() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      snapshot: { type: "string" }, base: { type: "string" },
      local: { type: "string" }, remote: { type: "boolean" },
      "writes-frozen": { type: "boolean" }, "resize-oversized": { type: "boolean" },
      "write-budget": { type: "string" },
    },
  });
  const [action] = positionals;
  const { snapshot, base, local, remote } = values;
  check(positionals.length === 1 && snapshot, usage);
  check(["backup", "dry-run", "check-source", "import", "verify"].includes(action), usage);
  check(action === "backup" || !base, usage);
  if (action === "dry-run") check(!remote && !local, usage);
  else if (action === "backup" || action === "check-source") check(remote && !local, usage);
  else check(Boolean(remote) !== Boolean(local), usage);
  if (action === "import" && remote) {
    check(values["writes-frozen"], "本番での承認と全経路の書き込み停止を確認後に --writes-frozen が必要です");
  }
  const budget = Number(values["write-budget"] ?? 80_000);
  check(Number.isInteger(budget) && budget >= 7 && budget <= 80_000, usage);
  return { action, snapshot, base, local, remote, budget, resize: values["resize-oversized"] };
}

async function run(query: Query, plan: Plan, action: string, budget: number) {
  if (action === "import") return transfer(query, plan, budget);
  await verify(query, plan);
  return { verified: true };
}

async function main() {
  process.umask(0o077);
  const { action, snapshot, base, local, remote, budget, resize } = options();
  const account = process.env.CLOUDFLARE_ACCOUNT_ID ?? "";
  const r2 = remote ? cloudflare(account, process.env.BODOBAKO_R2_READ_TOKEN ?? "") : null;
  if (action === "backup" && r2) {
    const previous = base ? openBase(base) : undefined;
    try {
      console.log(await backup(r2, snapshot, previous));
    } finally {
      previous?.db.close();
    }
    return;
  }
  const source = openSnapshot(snapshot);
  try {
    if (r2) await checkSource(r2, source.db);
    if (action === "check-source") {
      console.log({ objects: source.count, matched: true });
      return;
    }
    const plan = await buildPlan(source, resize);
    try {
      console.log(plan.summary);
      if (action === "dry-run") return;
      const binding = readFileSync(configPath, "utf8").split("[[d1_databases]]").slice(1)
        .map(block => block.split("[[")[0]).find(block => /^\s*binding\s*=\s*"USER_DB"\s*$/m.test(block));
      const databaseId = binding?.match(/^\s*database_id\s*=\s*"([a-f0-9-]+)"\s*$/m)?.[1];
      check(databaseId, "Wrangler の USER_DB 設定を確認してください");
      if (local) {
        // Wrangler 3 の --persist-to と同じ場所で、D1 だけを開く。
        const localD1 = new Miniflare({
          modules: true, script: "", cf: false, d1Databases: { USER_DB: databaseId },
          d1Persist: join(privateDirectory(local), "v3", "d1"),
        });
        try {
          const db = await localD1.getD1Database("USER_DB");
          console.log(await run(localQuery(db), plan, action, budget));
        } finally {
          await localD1.dispose();
        }
      } else if (r2) {
        check(databaseId === process.env.BODOBAKO_D1_ID, "D1 の ID が Wrangler と一致しません");
        const d1 = cloudflare(account, process.env.BODOBAKO_D1_TOKEN ?? "");
        const result = await run(remoteQuery(d1, databaseId), plan, action, budget);
        await checkSource(r2, source.db);
        console.log(result);
      }
    } finally {
      plan.db.close();
    }
  } finally {
    source.db.close();
  }
}

main().catch(error => {
  console.error(error instanceof MigrationError ? error.message :
    "移行を停止しました。引数・権限・バックアップ・通信・DB の状態を安全な端末で確認してください");
  process.exitCode = 1;
});
