import { strict as assert } from "node:assert";
import { test } from "node:test";
import { colorFixture } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { participants, seatX } from "./film/contest/stage.js";
import { resultFrame, runInfo, sourceText, type Shot } from "./film/script.js";
import { srt, timeline } from "./film/voice.js";

test("話者・宛先が入れ替わっても、駒の座標と残された席を固定する",()=>{
  const {ids}=buildReplay(colorFixture());
  assert.deepEqual(ids.map(id=>seatX(ids,id)),[192,576,960,1344,1728]);
  const a=participants({speaker:"GREEN",to:["PURPLE"]});
  const b=participants({speaker:"PURPLE",to:["GREEN"]});
  const layout=(v:string[])=>v.map(id=>seatX(ids,id));
  assert.deepEqual(layout(a.to),layout(b.from));
  assert.deepEqual(layout(a.from),layout(b.to));
  assert.throws(()=>seatX(ids,"VEGA"));
  assert.deepEqual(participants({speaker:"GREEN",to:[]}),{from:["GREEN"],to:[]});
  assert.deepEqual(participants({speaker:"GREEN",second:{speaker:"YELLOW",audio:""},partner:"YELLOW",to:["BLUE"]}),
    {from:["GREEN","YELLOW"],to:["BLUE"]});
});

test("呼びかけは公開発言だけに付けられ、同時提出は当該の巡の記録だけを採用する",()=>{
  const r=buildReplay(colorFixture());
  const a:Shot={event:2,scene:"table",source:"publicSpeech",text:"今日は雨だね。",to:["RED","YELLOW"]};
  assert.equal(sourceText(r,a),"GREEN");
  assert.throws(()=>sourceText(r,{...a,to:["GREEN"]}),/宛先/);
  assert.throws(()=>sourceText(r,{...a,to:["RED","RED"]}),/宛先/);
  assert.throws(()=>sourceText(r,{...a,to:["BLUE"],partner:"RED"}),/宛先/);
  assert.throws(()=>sourceText(r,{...a,scene:"aside",source:"privateComment"}),/宛先/);
  assert.throws(()=>sourceText(r,{...a,simultaneous:[2,2]}),/同時/);
  const other={...r.timeline[2],id:"BLUE"};
  r.timeline.push(other);
  const index=r.timeline.length-1;
  assert.equal(sourceText(r,{...a,simultaneous:[2,index]}),"GREEN");
  other.turn++;
  assert.throws(()=>sourceText(r,{...a,simultaneous:[2,index]}),/同時/);
});

const silent={version:"silent",synthesize(){throw Error("音声不要")}};

test("水汲みの連続再生でも欠けた手番・翌日の手をつなげない",()=>{
  const r=buildReplay(colorFixture());
  const c:Shot={event:8,scene:"action",text:"",run:[6,8,10,12]};
  const run=runInfo(r,c)!;
  assert.equal(run.index,1);
  assert.equal(run.start,r.timeline[6].position-1);
  assert.equal(run.end,r.timeline[12].position);
  for(const list of [[8,12],[4,6,8],[8,8],[6,8,10,12,18],[10,12],[6]]){
    assert.throws(()=>sourceText(r,{...c,run:list}),/水汲み/);
  }
});

test("最後の玉を引き終えるまで音声と字幕に結果を出さない",async()=>{
  const r=buildReplay(colorFixture());
  const c:Shot={scene:"roll",event:4,chooseAt:1.15,narrateAt:"result",text:"",hold:4};
  const [clip]=await timeline(r,[c],silent);
  assert.equal(resultFrame(r,c),69);
  assert.equal(clip.lead,resultFrame(r,c));
  assert.match(srt([{...clip,text:"白"}]),/00:00:02,300 -->/);
  assert.throws(()=>sourceText(r,{...c,scene:"day",chooseAt:undefined}),/手番/);
  assert.throws(()=>sourceText(r,{...c,narrateAt:-1}),/開始時刻/);
  await assert.rejects(timeline(r,[{...c,hold:1}],silent),/結果/);
});

test("外付け字幕でも、話者・名指しと卓全体への提案を見分けられる",async()=>{
  const r=buildReplay(colorFixture());
  const [c]=await timeline(r,[{scene:"table",event:2,text:"",hold:2}],silent);
  const a={...c,text:"今日は雨だね。",speaker:"GREEN" as const};
  assert.match(srt([{...a,to:["RED"]}]),/【緑→赤】今日は雨だね。/);
  assert.match(srt([{...a,to:[]}]),/【緑→全員】/);
});
