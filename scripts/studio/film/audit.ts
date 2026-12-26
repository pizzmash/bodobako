import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildReplay, readRecord } from "../replay.js";
import { inspect } from "./inspect.js";
import { colorTable } from "./script.js";
import { contestCoverage } from "./contest/coverage.js";
import { inspectWipes } from "./transitions.js";

const name = process.argv[2];
const replay = buildReplay(readRecord(name));
const folder = ".studio/" + name;
const clips = JSON.parse(readFileSync(folder + "/film/timeline.json", "utf8"));
const report = inspect(replay, clips, folder + "/film");
mkdirSync(folder + "/qc", { recursive: true, mode: 0o700 });
if (colorTable(replay.ids)) {
  const wipes=inspectWipes(folder+"/film/movie.mp4",clips);
  mkdirSync(folder+"/qc/readability",{recursive:true,mode:0o700});
  writeFileSync(folder+"/qc/readability/wipes.json",JSON.stringify(wipes,null,2)+"\n",{mode:0o600});
  console.log("切り替え開始時の映り込み",wipes.filter(v=>!v.ok).length,"件 /",wipes.length,"か所");
  if (wipes.some(v=>!v.ok))process.exitCode=1;
  const coverage = contestCoverage(replay, clips);
  writeFileSync(folder + "/qc/coverage.json", JSON.stringify(coverage, null, 2), { mode: 0o600 });
  console.log("手番と投票の掲載範囲", coverage.summary);
  const { missingActions, missingDays, missingVotes, omittedExits } = coverage.summary;
  if (replay.version !== "fixture" && (missingActions.length || missingDays.length || missingVotes.length || omittedExits.length))
    process.exitCode = 1;
}
writeFileSync(folder + "/qc/report.json", JSON.stringify(report, null, 2), { mode: 0o600 });
console.log(JSON.stringify(report.summary, null, 2));
if (report.summary.truePeak > -1 || report.summary.review.length || report.summary.events.length) {
  console.warn("音声・映像の確認箇所をレポートに記録しました");
  process.exitCode = 1;
}
