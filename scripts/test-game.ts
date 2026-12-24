import { spawnSync } from "node:child_process";
import { getAllGames, getGameDefinition } from "../packages/shared/src/games/index.js";

const [id, ...args] = process.argv.slice(2);
if (!getGameDefinition(id)) {
  console.error("ゲームIDを指定してください", getAllGames().map((d) => d.id).join(", "));
  process.exit(1);
}
const result = spawnSync(process.execPath, [
  process.env.npm_execpath!, "test", "-w", "packages/shared", "--", `src/games/${id}/`, "src/games/__tests__/registry.test.ts", ...args,
], { stdio: "inherit" });
process.exitCode = result.status ?? 1;
