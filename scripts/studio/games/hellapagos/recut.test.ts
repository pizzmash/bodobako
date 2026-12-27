import { compareBand } from "./film/caption-audit.js";
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { colorFixture } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { participants, seatX } from "./film/contest/stage.js";
import { captionCues, fps, isPiece, raftBuilders, resultFrame, runInfo, sourceText, trustChange, type Shot } from "./film/script.js";
import { effectTimes, voiceBalance } from "./film/mix.js";
import { srt, timeline } from "./film/voice.js";
import { Director } from "./film/director.js";
import { rules } from "./film/contest/intro.js";
import { lineBand, wipe } from "./film/contest/skin.js";
import { W, H } from "./film/paint.js";
import { recallEvidence } from "./film/contest/story.js";
import { ammunitionLeft } from "./film/contest/conflict.js";
import { portionFrame, supplyPosition } from "./film/contest/supplies.js";
import { MotionScan } from "../../core/film/motion.js";
import { coveredPixels } from "./film/transitions.js";
import { summarize } from "./stats.js";
import { cardName } from "./decisions.js";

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

test("帯のないカット境界とカット内を含め、１～11コマの逆戻りを検出する",()=>{
  const dark = new Uint8Array(128).fill(25);
  const flash = new Uint8Array(128).fill(178);
  const noise = new Uint8Array(128).fill(27);
  noise[3] = 188;
  for (const length of [1, 2, 11, 12]) {
    const scan = new MotionScan([{start:0},{start:2}]);
    for (const pixels of [dark, dark, ...Array<Uint8Array>(length).fill(flash), noise]) scan.push(pixels);
    const result = scan.report();
    assert.deepEqual(result.candidates, length <= 11 ? [{frame:2,length}] : []);
    assert.deepEqual(result.jumps,[length + 2]);
    assert.equal(result.boundaries,1);
    assert.equal(result.frames,length + 3);
  }
  const cut = new MotionScan([{start:0},{start:3}]);
  for (const pixels of [dark,noise,dark,flash,flash]) cut.push(pixels);
  assert.deepEqual(cut.report(),{frames:5,boundaries:1,candidates:[],jumps:[]});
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

test("水汲みで増えた分を各人の手番で示し、ボトルの使用と区別する",async()=>{
  const r=buildReplay(colorFixture());
  const [water]=await timeline(r,[{event:8,scene:"action",text:"",run:[6,8,10,12],hold:2}],silent);
  const d=new Director(r);
  d.image=()=>{};
  const draw=(frame:number)=>{
    const labels:string[]=[];
    d.text=(s,_x,_y,size)=>{labels.push(String(s));return size};
    d.item=kind=>{assert.notEqual(kind,"bottle")};
    d.frame(water,frame);
    assert(labels.includes("水汲み"));
    return labels.filter(s=>s.startsWith("＋"));
  };
  const f=resultFrame(r,water);
  assert.deepEqual(draw(f-1),["＋2"]);
  assert.deepEqual(draw(f),["＋2","＋2"]);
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
  assert.match(srt([{...a,source:"review"}]),/【緑・振り返り】/);
  const aside={...a,source:"privateComment" as const,captionCuts:[{after:"今日は",frame:20}]};
  assert.deepEqual(srt([aside]).split("\n").filter(line=>line.startsWith("【")),
    ["【緑・心の声】今日は","【緑・心の声】雨だね。"]);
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

test("録音はつなげたまま、台詞の続きは本人が言う瞬間まで隠す",async()=>{
  const r=buildReplay(colorFixture());
  const [base]=await timeline(r,[{scene:"table",event:2,text:"",hold:4}],silent);
  const a={...base,lead:6,text:"答えは、青。",voiceFrames:90,captionCuts:[{after:"答えは、",frame:60}]};
  const cues=captionCues(a);
  assert.deepEqual(cues,[{begin:6,end:66,lines:["答えは、"]},{begin:66,end:96,lines:["青。"]}]);
  assert.equal(srt([a]),"1\n00:00:00,200 --> 00:00:02,200\n答えは、\n\n2\n00:00:02,200 --> 00:00:03,200\n青。\n");
  assert.equal(cues.flatMap(v=>v.lines).join(""),a.text);
  for(const frame of [12,82,90,-1,57.3])assert.throws(()=>captionCues({...a,captionCuts:[{after:"答えは、",frame}]}));
  assert.throws(()=>captionCues({...a,captionCuts:[{after:"別の文",frame:60}]}));
  assert.throws(()=>sourceText(r,{...a,breakAfter:"答えは、"}));
  assert.throws(()=>captionCues({...a,text:"答えは、　青。",captionCuts:[...a.captionCuts,{after:"答えは、　",frame:75}]}));
});

test("同じ会話中に切り替わる字幕と見出しが答えを先取りしない",async()=>{
  const r=buildReplay(colorFixture());
  const [base]=await timeline(r,[{scene:"duet",event:2,text:"",hold:3}],silent);
  const c={...base,text:"今日は雨だね。",speaker:"GREEN" as const,source:"publicSpeech" as const,
    to:["RED" as const],lead:6,voiceFrames:68,captionCuts:[{after:"今日は",frame:38}],
    delayTitle:true,title:"大雨"};
  assert.equal(sourceText(r,c),"GREEN");
  assert.throws(()=>sourceText(r,{...c,captionCuts:undefined}),/見出し/);
  const d=new Director(r);
  d.image=()=>{};
  const labels=(frame:number)=>{
    const list:string[]=[];
    d.text=(s,_x,_y,size)=>{list.push(String(s));return size};
    d.frame(c,frame);
    return list;
  };
  const before=labels(43),after=labels(44);
  assert(before.includes("今日は") && !before.includes("雨だね。") && !before.includes("大雨"));
  assert(!after.includes("今日は") && after.includes("雨だね。") && after.includes("大雨"));
  for(const list of [before,after]){
    assert(list.includes("赤へ"));
    assert(!list.some(v=>/同時提出|非公開|判定|注目/.test(v)));
  }
});

test("回想は同じ日に２人で１席を完成させた場合だけ。左右は元の席順を保つ",()=>{
  const r=buildReplay(colorFixture());
  const [a,b]=[6,8].map(i=>r.timeline[i]);
  for(const [i,e] of [a,b].entries()){
    assert(e.move?.type==="act");
    e.move.action="chop";
    const after=r.positions[e.position].state.board, before=r.positions[e.position-1].state.board;
    before.wood=i*3;after.wood=3-i*3;
    before.rafts=0;after.rafts=i;
    Object.assign(after.actionResult!,{action:"chop",actor:r.ids.indexOf(e.id!),gain:3,built:i});
  }
  const text="あのいかだ、覚えてる？";
  const event=r.timeline.push({id:"BLUE",position:b.position,turn:98,stage:"salon",
    reply:{id:"BLUE",at:98,publicSpeech:text},trust:{},messages:[]})-1;
  const c:Shot={scene:"duet",event,source:"publicSpeech",text,jointRaft:[6,8],to:["GREEN"]};
  assert.deepEqual(raftBuilders(r,c),{ids:["GREEN","BLUE"],day:1,seats:1});
  assert.equal(sourceText(r,c),"BLUE");
  assert.throws(()=>sourceText(r,{...c,to:["RED"]}),/１席/);
  assert.throws(()=>sourceText(r,{...c,jointRaft:[8,6]}),/木/);
  r.positions[b.position].state.board.rafts=0;
  assert.throws(()=>sourceText(r,c),/１席/);
});

test("感想戦の釣果には手札から出した食料が含まれない",()=>{
  const r=buildReplay(colorFixture());
  const e=r.timeline[6];
  assert(e.move?.type==="act");
  e.move.action="fish";
  const board=r.positions[e.position].state.board;
  Object.assign(board.actionResult!,{action:"fish",gain:2});
  board.log.unshift({...board.log[0],playerId:e.id!,message:"食料 ＋3",seq:board.log[0].seq+1});
  const total=summarize(r).totals[e.id!];
  assert.equal(total.fishCaught,2);
  assert(total.foodAdded>=3);
  assert.equal(cardName("basket"),"バスケット");
});

test("残弾の表示には発砲・略奪の前後それぞれの本人の手札だけを使う",()=>{
  const r=buildReplay(colorFixture());
  const d=new Director(r);
  d.e=r.timeline[6];
  const {position}=d.e, seat=r.ids.indexOf("PURPLE");
  const bullet=(serial:number)=>({key:serial,serial,kind:"bullet" as const});
  const before=r.positions[position-1].state.hands,after=r.positions[position].state.hands;
  before[seat]=[bullet(1),bullet(2),{key:3,serial:3,kind:"gun"}];
  after[seat]=before[seat].slice(1);
  after[r.ids.indexOf("RED")]=[bullet(4)];
  const labels:string[]=[];
  d.text=(s,_x,_y,size)=>{labels.push(String(s));return size};
  ammunitionLeft(d,"PURPLE",false);
  ammunitionLeft(d,"PURPLE",true);
  after[seat]=[];
  ammunitionLeft(d,"PURPLE",true);
  assert.deepEqual(labels,["紫の弾 2発","紫の弾 1発","紫の弾 0発"]);
});

test("信頼度は本人の点数を読み上げるコマで変わり、結論を先に見せない",async()=>{
  const r=buildReplay(colorFixture());
  const add=(score:number)=>r.timeline.push({stage:"talk",turn:r.timeline.length,position:1,id:"PURPLE",
    reply:{at:r.timeline.length,id:"PURPLE",trust:{GREEN:score}},trust:{PURPLE:{GREEN:score}},messages:[]})-1;
  add(75);
  const event=add(5);
  const [base]=await timeline(r,[{scene:"history",event,text:"",focus:"PURPLE",hold:4,
    change:{event,target:"GREEN",label:"鍵を受け取った紫"}}],silent);
  const c={...base,text:"７５点から、５点。",lead:9,voiceFrames:89,captionCuts:[{after:"７５点から、",frame:55}]};
  const d=new Director(r);
  d.image=()=>{};
  const score=(frame:number)=>{
    const values:string[]=[];
    d.text=(s,_x,y,size)=>{if(y>120)values.push(String(s));return size};
    d.frame(c,frame);
    return values.filter(s=>/^\d+$/.test(s));
  };
  assert.deepEqual(score(63),["75"]);
  assert.deepEqual(score(64),["5"]);
  assert.deepEqual(score(c.frames-1),["5"]);
});

test("予告で弾を持っているのは要求した本人ではなく、名指しされた相手",()=>{
  const r=buildReplay(colorFixture());
  const e=r.timeline[2];
  const text="黄、弾を今渡して。赤と黄を残す。全員動いたら撃つよ。";
  e.reply={...e.reply!,publicSpeech:text};
  const shot:Shot={scene:"hook",event:2,source:"publicSpeech",text:"黄、弾を今渡して。赤と黄を残す。",
    to:["YELLOW"],topicCard:"bullet"};
  const hands=r.positions[e.position].state.hands;
  const holder=hands[r.ids.indexOf("YELLOW")];
  const speaker=hands[r.ids.indexOf(e.id!)];
  speaker[0]={...speaker[0],kind:"bullet"};
  for(const v of holder)v.kind="bottle";
  assert.throws(()=>sourceText(r,shot),/弾を求めた相手/);
  holder[0]={...holder[0],kind:"bullet"};
  assert.equal(sourceText(r,shot),e.id);
  assert.throws(()=>sourceText(r,{...shot,to:[]}),/弾を求めた相手/);
  assert.throws(()=>sourceText(r,{...shot,text:"全員動いたら撃つよ。"}),/弾を求めた相手/);
});

test("共有物資は手札を含めず、玉が止まるコマと配給を差し引くコマで更新する",async()=>{
  const r=buildReplay(colorFixture());
  const [roll,water,night]=await timeline(r,[
    {scene:"roll",event:4,text:"",hold:5},{scene:"action",event:6,text:"",hold:4},
    {scene:"rule",rule:"portions",page:1,event:7,text:"",hold:5},
  ],silent);
  const d=new Director(r);
  const stock=(c:typeof roll,f:number)=>{
    const result:string[]=[];
    d.image=()=>{};
    d.item=(icon,_x,y)=>{if(y===62)result.push(icon)};
    d.text=(s,_x,y,size)=>{if(y===61)result.push(String(s));return size};
    d.frame(c,f);
    return result;
  };
  const before=["water","10","food","8","rafts","0"];
  const raft=["water","10","food","8","rafts","1"];
  assert.deepEqual(stock(roll,resultFrame(r,roll)-1),before);
  assert.deepEqual(stock(roll,resultFrame(r,roll)),raft);
  assert.deepEqual(stock(water,resultFrame(r,water)-1),raft);
  assert.deepEqual(stock(water,resultFrame(r,water)),["water","12","food","8","rafts","1"]);
  const paid={...night,lead:4,captionCuts:[{after:"今夜は",frame:31}]};
  assert.equal(portionFrame(paid),35);
  assert.equal(supplyPosition(r,paid,34),r.timeline[7].position-1);
  assert.equal(supplyPosition(r,paid,35),r.timeline[7].position);
  assert.equal(supplyPosition(r,{...roll,scene:"hook"},0),undefined);
  assert.equal(supplyPosition(r,{...roll,scene:"interview"},0),undefined);
  const recall={...roll,scene:"recall" as const,recall:{share:3,thanks:4,found:6,shot:8}};
  for (const [i,event] of [3,6,8].entries())
    assert.equal(supplyPosition(r,{...recall,page:i+1},11),r.timeline[event].position);
});

test("手持ちのサンド２枚を最初から表向きで示す。１枚使った後は２枚に見せられない",async()=>{
  const r=buildReplay(colorFixture());
  const event=2;
  const hand=r.positions[r.timeline[event].position].state.hands[r.ids.indexOf("YELLOW")];
  for(const [i,card] of hand.entries()) card.kind=i<2?"sandwich":"key";
  const mark={id:"YELLOW",kind:"sandwich" as const,at:0};
  const shot:Shot={scene:"inventory",page:1,event,text:"",hold:2,highlights:[mark,mark]};
  const [two]=await timeline(r,[shot],silent);
  const d=new Director(r);
  d.image=()=>{};
  const icons:string[]=[];
  d.item=kind=>{icons.push(kind)};
  d.frame(two,0);
  assert.equal(icons.filter(k=>k==="sandwich").length,2);
  const flip={...mark,at:.5};
  assert.throws(()=>sourceText(r,{...shot,highlights:[flip,flip]}),/強調/);
  assert.throws(()=>sourceText(r,{...shot,highlights:[flip,mark]}),/強調/);
  hand.shift();
  assert.throws(()=>sourceText(r,shot),/強調/);
  assert.throws(()=>sourceText(r,{...shot,highlights:[mark,flip]}),/強調/);
  assert.doesNotThrow(()=>sourceText(r,{...shot,highlights:[mark]}));
});

test("手札紹介は初期の４枚、途中の手元は同一人物の現物。会話は話者と所持者を分ける",async()=>{
  const r=buildReplay(colorFixture());
  const event=2;
  const first=r.positions[0].state.hands[r.ids.indexOf("YELLOW")];
  const hand=r.positions[1].state.hands[r.ids.indexOf("YELLOW")];
  const start:Shot={scene:"inventory",page:2,event,text:"",highlights:[{id:"YELLOW",kind:first[0].kind,at:.2}]};
  assert.doesNotThrow(()=>sourceText(r,start));
  hand[1]={...hand[1],serial:177};
  assert.throws(()=>sourceText(r,start),/最初に配られた/);
  assert.doesNotThrow(()=>sourceText(r,{...start,page:3}));
  assert.throws(()=>sourceText(r,{...start,page:3,highlights:[]}),/手元/);
  const [base]=await timeline(r,[{scene:"duet",event,text:"",hold:4}],silent);
  for(const v of hand)v.kind="key";
  hand[0]={...hand[0],kind:"mill"};
  const talk={...base,text:"今日は雨だね。",speaker:"GREEN" as const,source:"publicSpeech" as const,
    to:["RED" as const],lead:5,voiceFrames:75,captionCuts:[{after:"今日は",frame:36}],
    holdings:[{id:"YELLOW" as const,kind:"mill" as const,cue:1}]};
  assert.equal(sourceText(r,talk),"GREEN");
  const d=new Director(r);
  d.image=()=>{};
  const visible=(f:number)=>{
    const icons:string[]=[];
    d.item=(k)=>{icons.push(k)};
    d.frame(talk,f);
    return icons.includes("mill");
  };
  assert(!visible(40));assert(visible(41));
  assert.throws(()=>sourceText(r,{...talk,holdings:[{id:"YELLOW",kind:"bullet"}]}),/持ち主/);
  assert.throws(()=>sourceText(r,{...talk,holdings:[{id:"YELLOW",kind:"mill",cue:2}]}),/表示時刻/);
  assert.throws(()=>sourceText(r,{...talk,holdings:[...talk.holdings,...talk.holdings]}),/持ち主/);
});

test("毒ヘビでは未確定の獲得数を出さず、治療を見送ったときに基本の木を計上する",async()=>{
  const r=buildReplay(colorFixture());
  const [roll,explain]=await timeline(r,[
    {scene:"roll",event:4,text:"",hold:5},{scene:"rule",rule:"stock",page:3,event:5,text:"",focus:"YELLOW",hold:5},
  ],silent);
  const d=new Director(r);
  d.image=()=>{};
  const labels=(c:typeof roll,f:number)=>{
    const list:string[]=[];
    d.text=(s,_x,_y,size)=>{list.push(String(s));return size};
    d.frame(c,f);
    return list;
  };
  assert(labels(roll,110).includes("木　0＋6＝6本"));
  const e=r.timeline[4];
  assert(e.move?.type==="act" && e.move.action==="chop");
  e.move={...e.move,extra:2};
  const b=r.positions[e.position].state.board;
  b.interrupt={type:"snake",target:r.ids.indexOf("YELLOW"),safe:1,offeredBy:null};
  b.wood=3;
  b.rafts=0;
  Object.assign(b.actionResult!,{balls:[1,3],gain:0,built:0});
  const pending=labels(roll,110);
  assert(labels(roll,0).includes("伐採　玉を2個引く"));
  assert(pending.includes("伐採　玉を2個引く"));
  assert(!pending.some(s=>s.includes("追加2本")));
  assert(pending.includes("毒ヘビ！　追加なし"));
  assert(!pending.some(s=>/木.*＋0/.test(s)));
  r.timeline[5].move={...r.timeline[5].move!,type:"takeHit"};
  Object.assign(r.positions[r.timeline[5].position].state.board,{wood:4,rafts:0});
  const settled={...explain,text:"解毒剤なし。基本の１本。黄は休み。",lead:4,voiceFrames:109,
    captionCuts:[{after:"解毒剤なし。",frame:35},{after:"解毒剤なし。基本の１本。",frame:70}]};
  assert(labels(settled,38).includes("解毒剤なし"));
  assert(labels(settled,39).includes("木　3 → 4本"));
  assert(labels(settled,74).includes("黄はマヒ"));
});

test("会話の見出しを次の字幕で２人の手札に替え、札は持ち主の席順に保つ",async()=>{
  const r=buildReplay(colorFixture());
  const [base]=await timeline(r,[{scene:"duet",event:2,text:"",hold:4}],silent);
  const hands=r.positions[r.timeline[2].position].state.hands;
  hands[r.ids.indexOf("YELLOW")][0].kind="mill";
  hands[r.ids.indexOf("RED")][0].kind="dirty";
  const talk={...base,text:"今日は雨だね。",source:"publicSpeech" as const,speaker:"GREEN" as const,
    title:"黄の最初の案",lead:5,voiceFrames:75,captionCuts:[{after:"今日は",frame:36}],
    holdings:[{id:"RED" as const,kind:"dirty" as const,cue:1},{id:"YELLOW" as const,kind:"mill" as const,cue:1}]};
  assert.equal(sourceText(r,talk),"GREEN");
  const d=new Director(r);
  d.image=()=>{};
  const draw=(f:number)=>{
    const shown:string[]=[];
    d.text=(s,_x,_y,size)=>{if(s===talk.title)shown.push(s);return size};
    d.item=(kind)=>{if(kind==="dirty"||kind==="mill")shown.push(kind)};
    d.frame(talk,f);
    return shown;
  };
  assert.deepEqual(draw(40),[talk.title]);
  assert.deepEqual(draw(41),["mill","dirty"]);
  assert.throws(()=>sourceText(r,{...talk,delayTitle:true}),/表示時刻/);
  assert.throws(()=>sourceText(r,{...talk,holdings:talk.holdings.map(k=>({...k,cue:0}))}),/表示時刻/);
});

test("脱落で移った５枚のうち弾を先に示し、ミルと水は次の字幕まで伏せる",async()=>{
  const r=buildReplay(colorFixture());
  const [base]=await timeline(r,[{scene:"spoils",event:5,text:"",hold:6}],silent);
  const {position}=r.timeline[5];
  const from=r.ids.indexOf("RED"), to=r.ids.indexOf("PURPLE");
  const before=r.positions[position-1].state, after=r.positions[position].state;
  const kinds=["pants","club","dirty","mill","bullet"] as const;
  before.hands[from]=kinds.map((kind,i)=>({kind,serial:i+100,key:i+100}));
  after.hands[from]=[];
  after.hands[to]=before.hands[from].map(card=>({...card,key:card.key+50}));
  const clip={...base,text:"弾。ミルと水。全部で５枚。",lead:4,voiceFrames:151,topicCard:"bullet" as const,
    captionCuts:[{after:"弾。",frame:36},{after:"弾。ミルと水。",frame:85}]};
  const d=new Director(r);
  d.image=()=>{};
  const draw=(f:number)=>{
    const shown:string[]=[];
    d.item=(kind)=>{if(kinds.some(v=>kind===v))shown.push(kind)};
    d.frame(clip,f);
    return shown.sort();
  };
  assert.deepEqual(draw(39),["bullet"]);
  assert.deepEqual(draw(68),["bullet","dirty","mill"]);
  assert.deepEqual(draw(130),[...kinds].sort());
});
