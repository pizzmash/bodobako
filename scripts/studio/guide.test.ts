import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { colorFixture } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { dailyTurns } from "./decisions.js";
import { guideData, writeGuide } from "./film/contest/guide.js";
import { timeline } from "./film/voice.js";
import type { Shot } from "./film/script.js";

async function table(folder: string) {
  const replay = buildReplay(colorFixture());
  const edit: Shot[] = dailyTurns(replay).flatMap(day => [
    { scene:"day", event:day.start, text:"", hold:2, transition:true },
    ...day.turns.flat().sort((a,b)=>a-b).map(event => ({ scene:"action" as const,event,text:"",hold:3 })),
  ]);
  const clips = await timeline(replay,edit,{version:"test",synthesize(){throw Error("音声不要")}},folder);
  return { replay,clips };
}

test("手札ガイドは選択前を基準にし、全手番を収録時刻と１対１で対応させる", async t=>{
  const folder=mkdtempSync(join(tmpdir(),"bodo-guide-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const {replay,clips}=await table(folder);
  const { rows,cues,days }=guideData(replay,clips);
  assert.equal(rows.length,replay.positions.length);
  assert.equal(days.length,3);
  assert.equal(days.flatMap(d=>d.turns.flat()).length,13);
  for (const d of days) for (const [i,list] of d.turns.entries()) for (const {p,event,cue} of list) {
    assert.equal(p,replay.timeline[event].position-1);
    assert.equal(rows[p].seats[i].hasTurn,true);
    assert.equal(cues[cue].time,clips[cue].start/30);
    assert.equal(cues[cue].p,p);
  }
  const payload=JSON.stringify(rows);
  for(const word of ['"seed"', '"serial"', '"votes"', '"privateComment"', '"draw"', '"peeks"', '実は斧がある'])
    assert(!payload.includes(word));
});

test("手札ガイドで日にち・色・札の効果・手番・手動の局面に移動しモバイル幅でも表示できる", async t=>{
  const folder=mkdtempSync(join(tmpdir(),"bodo-guide-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const {replay,clips}=await table(folder);
  writeGuide(replay,clips,folder);
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const errors:string[]=[];
  page.setDefaultTimeout(3500);
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(pathToFileURL(join(folder,"guide.html")).href);
  assert.equal(await page.locator("#person button").count(),5);
  await page.locator("#days button").first().click();
  await page.locator("#person button").nth(1).click();
  assert.match(await page.innerText("#handtitle"),/緑の手札　4枚/);
  await page.locator("#cards summary").last().click();
  assert.match(await page.innerText("#cards details[open]"),/装備中、伐採/);
  await page.click("#jump button");
  assert.match(await page.innerText("#gear"),/斧/);
  assert.match(await page.innerText("#condition"),/安全分は2本/);
  await page.click("#forward");
  assert.equal(await page.getAttribute("#follow","aria-pressed"),"false");
  await page.click("#auto");
  await page.locator("#range").fill(String(replay.positions.length-1));
  assert.match(await page.innerText("#place"),/決着/);
  for(const width of [320,390,580,1000,1001,1440]) {
    await page.setViewportSize({width,height:900});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width));
  }
  assert.deepEqual(errors,[]);
});
