import { compareBand } from "./film/caption-audit.js";
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { colorFixture } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { participants, seatX } from "./film/contest/stage.js";
import { fps, isPiece, resultFrame, runInfo, sourceText, trustChange, type Shot } from "./film/script.js";
import { effectTimes, voiceBalance } from "./film/mix.js";
import { srt, timeline } from "./film/voice.js";
import { Director } from "./film/director.js";
import { rules } from "./film/contest/intro.js";
import { lineBand, wipe } from "./film/contest/skin.js";
import { W, H } from "./film/paint.js";
import { recallEvidence } from "./film/contest/story.js";
import { coveredPixels } from "./film/transitions.js";

test("圧縮後の帯も、最初と開き途中のどちらの映り込みも検出する",()=>{
  const size=240*136, data=new Uint8Array(size*11).fill(22);
  data[2*size]=230;
  assert(coveredPixels(data).ok);
  data[3*size-1]=230;
  assert(!coveredPixels(data).ok);
  data[3*size-1]=22;
  data.fill(115,0,size);
  assert(!coveredPixels(data).ok);
});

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

test("釣りと伐採の違いを先に示し、次の図で追加の２個を順番に開く",async()=>{
  const r=buildReplay(colorFixture());
  const explanation:Shot={event:1,scene:"rule",rule:"wood",text:"",hold:5};
  const [first,second]=await timeline(r,[explanation,{...explanation,page:1}],silent);
  const d=new Director(r);
  // 配布前の素材やインストール済みフォントに依存せず、各時点の表示を調べる。
  d.image=()=>{};
  const words=(c:typeof first,seconds:number)=>{
    const list:string[]=[];
    d.c=c;
    d.t=seconds;
    d.text=(value,_x,_y,size)=>{list.push(String(value));return size};
    rules(d);
    return list;
  };
  const bag=words(first,1);
  assert.deepEqual(bag.filter(s=>/^[123]$/.test(s)),["1","1","1","2","2","3"]);
  assert(bag.includes("釣りで黒") && bag.includes("毒ヘビ") && bag.includes("３匹"));
  for(const [t,n] of [[.2,0],[1.8,1],[4,2]]){
    const view=words(second,t);
    assert(view.includes("必ず１本") && view.includes("合計３本"));
    assert.equal(view.filter(s=>s==="白").length,n);
    assert.equal(view.filter(s=>s==="？").length,2-n);
  }
});

test("帯の初コマは次の画面を完全に覆い、一度開いた位置を再び隠さない",async()=>{
  const r=buildReplay(colorFixture());
  const [clip]=await timeline(r,[{scene:"day",event:1,text:"",transition:true,hold:2}],silent);
  const d=new Director(r);
  d.c=clip;
  const clear=new Set<number>();
  for(let frame=0;frame<=11;frame++){
    d.t=frame/30;
    d.rect(0,0,W,H,"#ff00ff");
    wipe(d);
    const data=d.g.getImageData(0,0,W,H).data;
    for(let y=0;y<H;y+=41)for(let x=0;x<W;x+=31){
      const i=(y*W+x)*4;
      const shown=data[i]===255&&data[i+1]===0&&data[i+2]===255;
      if(frame===0)assert(!shown);
      if(clear.has(i)||frame===11)assert(shown);
      if(shown)clear.add(i);
    }
  }
});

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
  assert.match(srt([{...clip,text:"白",voiceFrames:20}]),/00:00:02,300 -->/);
  assert.throws(()=>sourceText(r,{...c,scene:"day",chooseAt:undefined}),/手番/);
  assert.throws(()=>sourceText(r,{...c,narrateAt:-1}),/開始時刻/);
  await assert.rejects(timeline(r,[{...c,hold:1}],silent),/結果/);
});

test("外付け字幕でも、話者・名指しと卓全体への提案を見分けられる",async()=>{
  const r=buildReplay(colorFixture());
  const [c]=await timeline(r,[{scene:"table",event:2,text:"",hold:2}],silent);
  const a={...c,voiceFrames:50,text:"今日は雨だね。",speaker:"GREEN" as const};
  assert.match(srt([{...a,to:["RED"]}]),/【緑→赤】今日は雨だね。/);
  assert.match(srt([{...a,to:[]}]),/【緑→全員】/);
});

test("約束は１人の実際の発言からのみ引用でき、交換や発砲の捏造を拒否する",()=>{
  const r=buildReplay(colorFixture());
  const promises:[string,string]=["黄、黄と赤を残す。","青、青と赤は撃たない。"];
  const [a,b]=promises.map((text,i)=>r.timeline.push({id:"GREEN",position:1,turn:52+i,stage:"talk",
    reply:{id:"GREEN",at:52+i,publicSpeech:text},trust:{},messages:[]})-1);
  const shot:Shot={event:b,scene:"pledge",text:"",focus:"GREEN",pledges:[
    {event:a,text:"黄と赤を残す。",to:"YELLOW",spare:["RED","YELLOW"]},
    {event:b,text:"青と赤は撃たない。",to:"BLUE",spare:["BLUE","RED"]},
  ]};
  assert.doesNotThrow(()=>sourceText(r,shot));
  assert.throws(()=>sourceText(r,{...shot,event:a}),/約束/);
  assert.throws(()=>sourceText(r,{...shot,focus:"RED"}),/約束/);
  shot.pledges![1].text="青と紫は撃たない。";
  assert.throws(()=>sourceText(r,shot),/約束/);
  assert.throws(()=>recallEvidence(r,{scene:"recall",event:b,text:"",recall:{share:1,thanks:2,found:4,shot:6}}),/共有/);
});

test("発言の音像は卓の左右の順に並び、片耳にも残り、モノラル合成で音量を保つ",()=>{
  const {ids}=buildReplay(colorFixture());
  let prev=0;
  for(const speaker of ids){
    assert(isPiece(speaker));
    const [l,r]=voiceBalance(ids,{speaker,to:[]});
    assert.equal(l+r,2);
    assert(Math.min(l,r)>.85 && r>prev);
    prev=r;
    assert.deepEqual(voiceBalance(ids,{speaker}),[1,1]);
  }
});

test("開票前に候補を読む時間を設けると、１票目から映像と同時に音が鳴る",()=>{
  const r=buildReplay(colorFixture());
  const a:Shot={event:35,scene:"vote",text:"",label:"一斉開票",effect:"vote",openAt:.94};
  assert.doesNotThrow(()=>sourceText(r,a));
  const votes=effectTimes(r,a);
  assert.equal(votes.length,5);
  assert.equal(Math.round((votes[0]+.15)*fps),Math.ceil(a.openAt!*fps));
  for(const t of [-.1,NaN,Infinity])assert.throws(()=>sourceText(r,{...a,openAt:t}),/開票/);
  assert.throws(()=>sourceText(r,{...a,label:undefined}),/開票/);
  assert.throws(()=>sourceText(r,{...a,event:4}),/開票/);
});

test("信頼度の再掲は同じ人が以前に申告した同じ相手の数値に限る",()=>{
  const r=buildReplay(colorFixture());
  const add=(id:string,score:number)=>r.timeline.push({stage:"talk",turn:r.timeline.length,position:1,id,
    reply:{at:r.timeline.length,id,trust:{BLUE:score}},trust:{[id]:{BLUE:score}},messages:[]})-1;
  const wrong=add("PURPLE",65),earlier=add("GREEN",85);
  const previous=add("GREEN",20),event=add("GREEN",0);
  const change={event,earlier,target:"BLUE",label:"再掲"};
  const c:Shot={scene:"history",event,text:"",focus:"GREEN",change};
  const point=trustChange(r,c)!;
  assert.equal(point.before,20);
  assert.equal(point.after,0);
  assert("earlier" in point && point.earlier.value===85);
  for(const index of [wrong,previous,event,-1])assert.throws(
    ()=>trustChange(r,{...c,change:{...change,earlier:index}}),/過去/);
});

test("下の字幕は音声のある区間だけ。待ち時間や無言カットに別の文章を出さない", async () => {
  const r=buildReplay(colorFixture());
  const [base]=await timeline(r,[{scene:"table",event:2,text:"",hold:3}],silent);
  const spoken={...base,text:"釣ります。",lead:36,voiceFrames:24,prompt:"先に答えを出さない",narrateAt:1.2};
  const subtitles=(frame:number,c=spoken)=>{
    const labels:string[]=[];
    lineBand({
      c,e:r.timeline[c.event],t:frame/fps,rect:()=>{},
      text:(s:string)=>{ labels.push(s);return 75; },
    } as unknown as Director);
    return labels;
  };
  for (const frame of [0,3,35,60,89]) assert.deepEqual(subtitles(frame),[]);
  for (const frame of [36,43,59]) assert.deepEqual(subtitles(frame),["解説","釣ります。"]);
  assert.deepEqual(subtitles(41,{...spoken,voiceFrames:0}),[]);
  assert.deepEqual(subtitles(41,{...spoken,text:""}),[]);
  assert.equal(srt([spoken]),"1\n00:00:01,200 --> 00:00:02,000\n釣ります。\n");
  assert.equal(srt([base,{...spoken,voiceFrames:0}]),"");
});

test("書き出した字幕帯の空白・字幕残り・別の文字・圧縮誤差を区別する",()=>{
  const none=new Uint8Array([18,18,19,19,18,18]);
  const subtitle=new Uint8Array([18,89,145,19,184,18]);
  const close=new Uint8Array([20,85,147,18,180,18]);
  const different=new Uint8Array([18,18,185,151,89,18]);
  assert.equal(compareBand(none),1);
  assert.equal(compareBand(subtitle),0);
  assert(compareBand(close,subtitle)>.99);
  assert(compareBand(different,subtitle)<.975);
  assert(compareBand(none,subtitle)<.975);
  assert.equal(compareBand(new Uint8Array(6),subtitle),0);
});

test("過去の自分の発言でも、手元にない銃や別の手番を予告の絵に使わない",()=>{
  const r=buildReplay(colorFixture());
  const event=2;
  const e=r.timeline[event];
  const shot:Shot={event,scene:"hook",source:"publicSpeech",text:"今日は釣るよ。",prop:"rod"};
  e.reply={...e.reply!,publicSpeech:shot.text};
  assert.equal(sourceText(r,shot),e.id);
  assert.throws(()=>sourceText(r,{...shot,scene:"day"}),/小道具/);
  const hand=r.positions[e.position].state.hands[r.ids.indexOf(e.id!)];
  const first=hand[0];
  hand[0]={...first,kind:"basket"};
  assert.throws(()=>sourceText(r,{...shot,prop:"pistol"}),/小道具/);
  hand[0]={...first,kind:"gun"};
  assert.equal(sourceText(r,{...shot,prop:"pistol"}),e.id);
});
