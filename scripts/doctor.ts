import { existsSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { checkPorts, ports } from "./ports.js";

async function doctor() {
  const version = readFileSync(".node-version", "utf8").trim();
  if (process.versions.node !== version) console.warn(`Node ${process.versions.node} を使用中（検証版 ${version}）`);
  for (const file of ["packages/shared/dist/index.js", "node_modules/.bin/wrangler", chromium.executablePath()]) {
    if (!existsSync(file)) throw new Error(`${file} がありません。npm run setup を実行してください`);
  }
  for (const e2e of [false, true]) {
    const config = ports(e2e);
    console.log(e2e ? "E2E" : "Dev", config);
    await checkPorts(config);
  }
  console.log("開発環境の確認が完了しました。ゲスト対戦に Firebase の設定は不要です。");
}

doctor().catch((error) => { console.error(error.message); process.exitCode = 1; });
