import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { colorFixture } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { dailyTurns } from "./decisions.js";
import { guideData, writeGuide } from "./film/contest/guide.js";
import { revealedVotes } from "./film/contest/conflict.js";
import { contrast, provisions, weaponsAt } from "./film/contest/evidence.js";
import { contestCoverage } from "./film/contest/coverage.js";
import { timeline } from "./film/voice.js";
import { writeDesk } from "./film/review.js";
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
  assert.equal(days.flatMap(d=>d.report).filter(v=>v.action).length,13);
  assert.deepEqual(days[0].report[0],{id:"YELLOW",status:"木 ＋6　いかだ ＋1",action:"chop",event:4,extra:5});
  assert.equal(days[2].report.filter(e=>!e.action).length,2);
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

test("未開票の投票先を出さず、天候・全員の手札・各手番・得票・脱落の掲載漏れを検出", async t=>{
  const folder=mkdtempSync(join(tmpdir(),"bodo-cuts-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const {replay,clips}=await table(folder);
  const board=(event:number)=>replay.positions[replay.timeline[event].position].state.board;
  assert.deepEqual(revealedVotes(board(34)),[]);
  assert.equal(revealedVotes(board(35)).length,5);
  assert.equal(revealedVotes(board(40)).length,4);
  const trial=contestCoverage(replay,clips).summary;
  assert.deepEqual(trial.missingDays,[1,2,3]);
  assert.equal(trial.missingVotes.length,9);
  assert.deepEqual(trial.omittedExits,[36,41,54]);
  assert.deepEqual(trial.missingCards,[3]);
  assert.deepEqual(trial.missingDistributions,[36,41]);
  const extra:Shot[]=[
    {scene:"card",event:3,text:""},
    ...[36,41].map(event=>({scene:"spoils" as const,event,text:""})),
    ...[1,16,43].map(event=>({scene:"inventory" as const,event,text:""})),
    ...[35,40].map(event=>({scene:"vote" as const,event,text:""})),
    ...[36,41,54].map(event=>({scene:"exit" as const,event,text:""})),
  ];
  const all=[...clips,...extra.map(c=>({...clips[0],...c}))];
  const final=contestCoverage(replay,all).summary;
  assert.equal(final.actions,13);
  assert.equal(final.shown,13);
  assert.equal(final.cardAndTransferMovesShown,1);
  assert.deepEqual([...final.missingCards,...final.missingDistributions],[]);
  assert.throws(()=>contestCoverage(replay,[{...clips[0],scene:"shoot",event:3}]));
  assert.deepEqual([...final.missingDays,...final.missingActions,...final.missingVotes,...final.omittedExits],[]);
  assert.deepEqual(contestCoverage(replay,all.filter(c=>c.event!==4)).summary.missingActions,[4]);
  assert.throws(()=>contestCoverage(replay,[{...clips[0],scene:"exit",event:1}]));
});

test("不足時に共有できる札、指名された本人を直接助けられる札、まだ使えない札を区別する",()=>{
  const r=buildReplay(colorFixture());
  const resources=(event:number)=>provisions(r,r.timeline[event].position);
  assert.throws(()=>resources(1));
  const before=resources(28);
  assert.equal(before.resource,"food");
  assert.equal(before.rows[0].status,"今は使えない");
  assert.equal(before.rows[2].status,"共有");
  const after=resources(35);
  assert.equal(after.rows[0].status,"赤を救済");
  assert.equal(after.rows[2].status,"赤を救済・共有");
  assert.deepEqual(after.rows[2].save,["RED"]);
  assert.equal(after.rows[4].seat.cards.length,1);
  assert.throws(()=>resources(54));
});

test("発言の対比は本人の公開した言葉と実際の行動・開票済みの票だけを使う",()=>{
  const r=buildReplay(colorFixture());
  const quote={event:2,text:"今日は雨だね。"};
  const shot:Shot={scene:"compare",event:6,text:"",statement:{...quote,fact:"play"}};
  assert.equal(contrast(r,shot).id,"GREEN");
  assert.match(contrast(r,shot).result,/水/);
  assert.match(contrast(r,{...shot,event:3}).result,/斧.*装備/);
  assert.throws(()=>contrast(r,{...shot,event:4}));
  assert.throws(()=>contrast(r,{...shot,event:1}));
  const at={...shot,event:2,statement:{...quote,fact:"hand" as const}};
  assert.equal(contrast(r,at).result,"発言したときの手札");
  assert.equal(contrast(r,at).seat.cards.length,4);
  assert.equal(contrast(r,{...at,event:3}).seat.cards.length,3);
  assert.throws(()=>contrast(r,{...shot,statement:{event:2,text:"実は斧がある。",fact:"hand"}}));
  const vote:Shot={...shot,event:35,statement:{...quote,fact:"vote"}};
  assert.throws(()=>contrast(r,{...vote,event:34}));
  assert.equal(contrast(r,vote).result,"緑 → 赤 に１票");
  const weapons=weaponsAt(r,r.timeline[6].position);
  assert.equal(weapons.filter(s=>s.bullets>0).length,3);
  assert.equal(weapons.filter(s=>s.canShoot).length,0);
});

test("比較の画面から引用全文と記録の双方に移動でき、手札ガイドは発言者を追う",async t=>{
  const folder=mkdtempSync(join(tmpdir(),"bodo-source-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const {replay,clips}=await table(folder);
  const c={...clips[0],scene:"compare" as const,event:35,statement:{event:2,text:"今日は",fact:"vote" as const}};
  assert.equal(guideData(replay,[c]).cues[0].who,"GREEN");
  writeDesk(replay,[c],folder);
  const desk=readFileSync(join(folder,"review.html"),"utf8");
  const [cut]=JSON.parse(desk.match(/id="data">(.+)<\/script>/)![1]);
  assert.equal(cut.event,35);
  assert.equal(cut.related,2);
  assert.equal(cut.quote,"緑の公開発言　今日は雨だね。");
});

test("5人の手札を同時に比較し、日別の結果表とは選択前の時点を区別する", async t=>{
  const folder=mkdtempSync(join(tmpdir(),"bodo-cards-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const {replay,clips}=await table(folder);
  const {rows,days}=guideData(replay,clips);
  writeGuide(replay,clips,folder);
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:320,height:844}});
  page.setDefaultTimeout(4000);
  await page.goto(pathToFileURL(join(folder,"guide.html")).href);
  await page.locator("#together summary").click();
  const live=page.locator("#allHands button");
  await page.locator("#days button").first().click();
  await live.nth(1).click();
  assert.match(await page.innerText("#handtitle"),/緑の手札　4枚/);
  assert.equal(await page.locator("#allHands .worn").count(),0);
  assert.equal(await page.locator("#compare").getAttribute("open"),null);
  await page.click("#compareTitle");
  const turn=page.locator("#list button").nth(1);
  assert.equal(await turn.locator(".item:not(.worn)").count(),3);
  assert.match(await turn.locator(".worn").innerText(),/斧/);
  await turn.click();
  assert.match(await live.nth(1).locator(".worn").innerText(),/斧/);
  for(const day of days){
    await page.locator("#days button").nth(day.day-1).click();
    await page.locator("#compare").evaluate(el=>el.setAttribute("open",""));
    for(const [j,r] of day.report.entries()){
      const i=replay.ids.indexOf(r.id);
      const p=day.turns[i].find(t=>t.event===r.event)?.p??day.p;
      const s=rows[p].seats[i],label=page.locator("#list .holding").nth(j);
      assert.deepEqual(await label.locator(".item:not(.worn)").allTextContents(),s.cards.map(c=>c.name));
      if(!r.action)assert.match(await label.innerText(),/朝の手札/);
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  for(const [p,r] of rows.entries()){
    const shown=await page.locator("#range").evaluate((el,p)=>{
      (el as HTMLInputElement).value=String(p);
      el.dispatchEvent(new Event("input"));
      return [...document.querySelectorAll("#allHands button")].map(b=>
        [...b.querySelectorAll(".item:not(.worn)")].map(c=>[c.textContent,c.classList.contains("usable")]));
    },p);
    assert.deepEqual(shown,r.seats.map(s=>s.cards.map(c=>[c.name,c.usable])));
  }
});

test("手札ガイドで日にち・色・札の効果・手番・手動の局面に移動しモバイル幅でも表示できる", async t=>{
  const folder=mkdtempSync(join(tmpdir(),"bodo-guide-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const {replay,clips}=await table(folder);
  const opening={...clips[0],scene:"inventory" as const,highlights:[
    {at:.1,id:"GREEN",kind:"axe" as const},{at:1,id:"YELLOW",kind:"shell" as const},
  ]};
  writeGuide(replay,[opening,...clips.map(c=>({...c,start:c.start+opening.frames}))],folder);
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const errors:string[]=[];
  page.setDefaultTimeout(3500);
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(pathToFileURL(join(folder,"guide.html")).href);
  const current=page.locator('#cards details[aria-current="true"] strong');
  const showAt=async(time:number)=>page.locator("video").evaluate((el,t)=>{
    if(!(el instanceof HTMLVideoElement))throw Error("動画がありません");
    el.currentTime=t;
    el.dispatchEvent(new Event("timeupdate"));
  },time);
  await showAt(.5);
  assert.equal(await current.textContent(),"斧");
  await showAt(1.1);
  assert.equal(await current.textContent(),"ほら貝");
  await page.locator("#person button").nth(1).click();
  assert.match(await page.innerText("#handtitle"),/緑の手札/);
  assert.equal(await current.count(),0);
  await page.click("#auto");
  assert.equal(await current.textContent(),"ほら貝");
  assert.equal(await page.locator("#person button").count(),5);
  await page.locator("#days button").first().click();
  assert.equal(await current.count(),0);
  await page.locator("#person button").last().click();
  assert.match(await page.innerText("#cards"),/車の鍵[\s\S]*正式名　高級車の鍵/);
  await page.click("#auto");
  await page.click("#compareTitle");
  assert.equal(await page.locator("#list button").count(),5);
  assert.equal(await page.locator("#list .chosen").count(),5);
  assert.match(await page.locator("#list button").first().innerText(),/追加5本/);
  await page.locator("#list button").nth(1).click();
  assert.match(await page.innerText("#handtitle"),/緑の手札　3枚/);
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
  assert.equal(await page.locator("#compare").getAttribute("open"),null);
  await page.click("#compareTitle");
  assert.equal(await page.locator("#list button").count(),3);
  await page.locator("#chapter").evaluate(el=>el.append(new Option("10:51　10日目　弾を持つ２人と、銃を持つ１人")));
  for(const width of [320,390,580,1000,1001,1440]) {
    await page.setViewportSize({width,height:900});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width));
  }
  for (const width of [320,390,580]) {
    await page.setViewportSize({width,height:820});
    for (const id of ["roster","handtitle","how","navigation"]) {
      await page.click(`#shortcuts button[aria-controls="${id}"]`);
      const bounds=await page.evaluate(target=>{
        const [video,player,anchor]=["video","player",target].map(name=>
          document.getElementById(name)!.getBoundingClientRect());
        return [video.top,player.bottom,anchor.top,innerHeight];
      },id);
      const [film,bottom,target,height]=bounds;
      assert(film>=-1 && target>=bottom-1 && target<height, id+" "+bounds.join("/"));
    }
    assert(await page.locator("#how").evaluate(el=>el.hasAttribute("open")));
  }
  await page.setViewportSize({width:844,height:390});
  assert.equal(await page.locator("#shortcuts").isVisible(),false);
  assert.deepEqual(errors,[]);
});

test("会話履歴は話者と宛先で戻れて、予告・今後の発言・独白を混ぜない",async t=>{
  const folder=mkdtempSync(join(tmpdir(),"bodo-talk-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const {replay,clips}=await table(folder);
  const a={...clips[0],event:2,speaker:"GREEN" as const,scene:"duet" as const,
    source:"publicSpeech" as const,to:["RED" as const],text:"今日は雨だね。"};
  const n=a.frames;
  const cuts=[{...a,scene:"hook" as const,text:"予告"},
    {...a,start:n,to:[],text:"今日は"},
    {...a,start:n*2,scene:"aside" as const,source:"privateComment" as const,to:undefined,text:"実は斧がある。"},
    {...a,start:n*3,text:"雨だね。"},
    {...a,start:n*4,speaker:"RED" as const,to:["GREEN" as const,"YELLOW" as const],text:"これからの発言"}];
  const data=guideData(replay,cuts);
  assert.equal(data.cues[0].p,0);
  assert.equal(data.cues[2].speech,undefined);
  writeGuide(replay,cuts,folder);
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:320,height:820}});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(3500);
  await page.goto(pathToFileURL(join(folder,"guide.html")).href);
  await page.click('#shortcuts button[aria-controls="dialogue"]');
  // select はラベルが切れてもページの横幅が変わらない。矢印を含む自然幅と比べる。
  for (const id of ["fromVoice","toVoice"]) {
    const { available, needed } = await page.locator("#"+id).evaluate(el=>{
      const sample=el.cloneNode(true) as HTMLSelectElement;
      sample.removeAttribute("id");
      Object.assign(sample.style,{position:"absolute",visibility:"hidden",width:"max-content",maxWidth:"none"});
      el.after(sample);
      const needed=sample.offsetWidth;
      sample.remove();
      return {available:(el as HTMLSelectElement).offsetWidth,needed};
    });
    assert(available>=needed,`${id} に必要な幅 ${needed}px、表示幅 ${available}px`);
  }
  const lines=page.locator("#quotes button span");
  await lines.first().waitFor();
  assert.deepEqual(await lines.allTextContents(),["予告"]);
  await page.evaluate((t)=>{
    const video=document.querySelector("video")!;
    video.currentTime=t;
    video.dispatchEvent(new Event("timeupdate"));
  },3*n/30+.5);
  assert.deepEqual(await lines.allTextContents(),["雨だね。","今日は"]);
  await page.selectOption("#toVoice","RED");
  assert.deepEqual(await lines.allTextContents(),["雨だね。"]);
  await page.selectOption("#fromVoice","BLUE");
  assert.equal(await lines.count(),0);
  await page.click("#resetTalk");
  await page.selectOption("#toVoice","table");
  assert.deepEqual(await lines.allTextContents(),["今日は"]);
  await page.locator("#quotes button").first().click();
  assert.equal(await page.locator("#quotes button[aria-current=true]").count(),1);
  assert.equal(await page.evaluate(()=>document.querySelector("video")!.currentTime),n/30);
  assert(await page.locator("#resumeTalk").isVisible());
  await page.click("#resumeTalk");
  assert.equal(await page.evaluate(()=>document.querySelector("video")!.currentTime),3*n/30+.5);
  assert(await page.locator("#resumeTalk").isHidden());
  assert(await page.locator("#reverseTalk").isHidden());
  await page.selectOption("#fromVoice","RED");
  await page.selectOption("#toVoice","GREEN");
  assert.equal(await lines.count(),0);
  await page.check("#reverseTalk");
  assert.deepEqual(await lines.allTextContents(),["雨だね。"]);
  await page.evaluate((t)=>{
    const video=document.querySelector("video")!;
    video.currentTime=t;
    video.dispatchEvent(new Event("timeupdate"));
  },4*n/30+.5);
  assert.deepEqual(await lines.allTextContents(),["これからの発言","雨だね。"]);
  assert.deepEqual(await page.locator("#quotes .pair").allTextContents(),["緑へ←赤から","緑から→赤へ"]);
  assert.equal(await page.locator("#quotes").getByText("黄にも").count(),1);
  const left=await page.locator("#quotes .pair b:first-child").evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x));
  assert.equal(left[0],left[1]);
  await page.click("#resetTalk");
  assert(await page.locator("#reverseTalk").isHidden());
  assert(!await page.isChecked("#reverseTalk"));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
});

test("試写ページの手札と在庫は結果が出たフレームで更新する",async t=>{
  const folder=mkdtempSync(join(tmpdir(),"bodo-result-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const {replay,clips}=await table(folder);
  const a=clips.find(c=>c.event===4)!;
  const [c]=guideData(replay,[{...a,chooseAt:1.15,narrateAt:"result"}]).cues;
  assert.equal(c.p,replay.timeline[4].position-1);
  assert.equal(c.result,(a.start+69)/30);
});
