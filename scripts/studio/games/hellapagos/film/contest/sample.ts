import { mkdirSync, writeFileSync } from "node:fs";
import { colorFixture } from "../../fixture.js";
import { buildReplay } from "../../replay.js";
import { render } from "../render.js";
import type { Shot } from "../script.js";

const edit: Shot[] = [
  { scene:"day", event:1, label:"画面テスト", text:"テスト用の対戦で、手札と行動の見方を紹介します。", effect:"surf" },
  { scene:"inventory", event:1, text:"画面には全員の手札。対戦中、相手に見えるのは枚数だけです。", hold:6 },
  { scene:"profile", event:2, source:"publicSpeech", title:"緑が全員に言ったこと", text:"今日は雨だね。", hold:2.6 },
  { scene:"aside", event:2, source:"privateComment", text:"実は斧がある。", effect:"card", hold:2.7, music:"huddle" },
  { scene:"inventory", event:3, focus:"GREEN", title:"斧を装備した緑", text:"緑が斧を装備。装備した札は、全員に見えます。", effect:"card" },
  { scene:"roll", event:4, text:"黄は伐採で、追加を5本。すべて白。木が6本揃って、いかだが完成。", effect:"wood", hold:5 },
  { scene:"action", event:6, text:"斧があれば、安全に木を2本取れます。でも緑は水を選びました。", effect:"splash" },
  { scene:"supply", event:27, text:"翌日の夜。5人に対し、食料は3つ。2人分の不足です。", transition:true, music:"tension" },
];
async function sample() {
  const folder = ".studio/color-sample";
  const record = colorFixture();
  mkdirSync(folder,{ recursive:true, mode:0o700 });
  writeFileSync(folder+"/record.json",JSON.stringify(record));
  writeFileSync(folder+"/edit.json",JSON.stringify(edit,null,2));
  await render(buildReplay(record),edit,folder+"/film");
}
void sample();
