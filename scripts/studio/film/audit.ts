import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildReplay, readRecord } from "../replay.js";
import { inspect } from "./inspect.js";

const name = process.argv[2];
const replay = buildReplay(readRecord(name));
const folder = ".studio/" + name;
const clips = JSON.parse(readFileSync(folder + "/film/timeline.json", "utf8"));
const report = inspect(replay, clips, folder + "/film");
mkdirSync(folder + "/qc", { recursive: true, mode: 0o700 });
writeFileSync(folder + "/qc/report.json", JSON.stringify(report, null, 2), { mode: 0o600 });
console.log(JSON.stringify(report.summary, null, 2));
if (report.summary.truePeak > -1 || report.summary.review.length || report.summary.events.length) {
  console.warn("音声・映像の確認箇所をレポートに記録しました");
  process.exitCode = 1;
}
