import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildReplay, readRecord } from "../replay.js";
import { inspect } from "./inspect.js";
import { colorTable } from "./script.js";
import { contestCoverage } from "./contest/coverage.js";
import { inspectWipes } from "./transitions.js";
import { inspectCaptions } from "./caption-audit.js";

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
  inspectCaptions(replay,clips,folder+"/film/movie.mp4").then(({motion, ...band})=>{
    writeFileSync(folder+"/qc/readability/whole-motion.json",JSON.stringify(motion,null,2)+"\n",{mode:0o600});
    // 意図的な効果音に合わせた動きも含むため、候補は該当コマを見て判断する。
    console.log("一瞬の逆戻りの候補",motion.candidates.length,"件、カット内の大きな変化",motion.jumps.length,"件");
    writeFileSync(folder+"/qc/readability/captions.json",JSON.stringify(band,null,2)+"\n",{mode:0o600});
    console.log("字幕帯の一致",band.frames,"フレーム中",band.problems.length,"区間に差異");
    if(band.problems.length)process.exitCode=1;
  }).catch(error=>{
    console.error(error);
    process.exitCode=1;
  });
  const coverage = contestCoverage(replay, clips);
  writeFileSync(folder + "/qc/coverage.json", JSON.stringify(coverage, null, 2), { mode: 0o600 });
  console.log("手番と投票の掲載範囲", coverage.summary);
  const { missingActions, missingDays, missingVotes, omittedExits, missingCards, missingTransfers, missingDistributions } = coverage.summary;
  if (replay.version !== "fixture" && [missingActions, missingDays, missingVotes, omittedExits,
      missingCards, missingTransfers, missingDistributions].some(list => list.length))
    process.exitCode = 1;
}
writeFileSync(folder + "/qc/report.json", JSON.stringify(report, null, 2), { mode: 0o600 });
console.log(JSON.stringify(report.summary, null, 2));
if (report.summary.truePeak > -1 || report.summary.review.length || report.summary.events.length) {
  console.warn("音声・映像の確認箇所をレポートに記録しました");
  process.exitCode = 1;
}
