import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mockMatch } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { resolveShot, variant, type Shot } from "./film/script.js";
import { isPiece, type Piece } from "../../core/film/cast.js";
import { boxOutcomes, branches, drawnNumbers, held, impact, offered, routes } from "./film/view.js";

const r=buildReplay(mockMatch(1).record);
const shot=(scene:Shot["scene"],turn:number,fields:Partial<Shot>={}):Shot=>({scene,turn,text:"",...fields});

test("数字を飛ばしたときの制約と箱の空きは別。箱に入らないだけで両列不可とは表示しない",()=>{
  const original=r.positions[0];
  const start={...original,track:{up:[2,4],down:[30,29],recycleBox:null}};
  const mid={...original,track:{up:[2,4,18],down:[30,29],recycleBox:null}};
  const end={...original,track:{up:[2,4,18],down:[30,29,12],recycleBox:15}};
  assert.deepEqual(routes(start.track,15),{up:true,recycle:true,down:true});
  assert.deepEqual(routes(mid.track,15),{up:false,recycle:true,down:true});
  assert.deepEqual(impact(start,mid).lost,[]);
  assert(impact(start,mid).tight.includes(15));
  assert.deepEqual(impact(mid,end).lost,[13,14,16,17]);
  assert.deepEqual(routes(end.track,16),{up:false,recycle:false,down:false});
  assert.deepEqual(routes(end.track,25),{up:true,recycle:false,down:false});
  assert.deepEqual(impact(end,mid).restored.slice(0,5),[12,13,14,15,16]);
  assert.throws(()=>resolveShot(r,shot("impact",11,{feature:14})));
});

test("手札に残した16は１でも６でも箱に置ける。焼却と当番の回収を区別し実戦を変えない",()=>{
  const s=r.positions[23], original=structuredClone(s);
  assert.equal(s.track.recycleBox,21);
  assert.deepEqual(routes(s.track,16),{up:false,recycle:false,down:false});
  const [one,six]=boxOutcomes(s);
  for(const after of [one,six]){
    assert.deepEqual(routes(after.track,16),{up:false,recycle:true,down:false});
    assert.deepEqual(after.track,{...s.track,recycleBox:null});
  }
  assert.deepEqual(one.burnedCards,[21]);
  assert.deepEqual(one.hands,s.hands);
  assert.deepEqual(six.burnedCards,[]);
  assert.deepEqual(six.hands,{...s.hands,YELLOW:[...s.hands.YELLOW,21]});
  assert.deepEqual(s,original);
});

test("１と６の図解は効果ごとに字幕を分け、箱が空のときとイベント中の盤面を混同しない",()=>{
  const box=shot("lesson",23,{lesson:"box",show:"rule",text:"振る前に|１で焼却|６で回収",cue:1});
  resolveShot(r,box);
  resolveShot(r,{...box,turn:0});
  assert.throws(()=>resolveShot(r,{...box,cue:2}));
  assert.throws(()=>resolveShot(r,{...box,turn:1}));
  assert.throws(()=>resolveShot(r,{...box,turn:19}));
  assert.throws(()=>resolveShot(r,{...box,position:1}));
  const extra=shot("lesson",1,{lesson:"extra"});
  resolveShot(r,extra);
  assert.throws(()=>resolveShot(r,{...extra,turn:19}));
  assert.throws(()=>resolveShot(r,{...extra,turn:23}));
  for(const lesson of ["keep","freed"] as const){
    resolveShot(r,shot("lesson",0,{lesson}));
    assert.throws(()=>resolveShot(r,shot("lesson",23,{lesson})));
  }
});

test("人数だけ発表する間は５席を伏せ、次の正体公開から手札の内訳を見せる",async()=>{
  const {coverage}=await import("./film/audit.js");
  const count=shot("lineup",0,{show:"counts",concealed:true});
  resolveShot(r,count);
  assert.throws(()=>resolveShot(r,{...count,concealed:false}));
  const reveal=shot("lineup",0), hand=shot("intent",0,{focus:"BLUE"});
  const {summary}=coverage(r,[count,reveal,hand]);
  assert.equal(summary.spectator,1);
  assert.deepEqual(summary.outOfOrder,[]);
  assert.deepEqual(coverage(r,[count,hand,reveal]).summary.outOfOrder,[1]);
});

test("手札・匿名提出・出所の開示を区別し、札を伏せた状態で持ち主の強調を許さない",()=>{
  assert.equal(held(r.positions[6],5),"YELLOW");
  assert.equal(offered(r.positions[7],5),"YELLOW");
  assert.equal(held(r.positions[8],5),undefined);
  resolveShot(r,shot("intent",6,{focus:"YELLOW",feature:5,target:"up"}));
  assert.throws(()=>resolveShot(r,shot("intent",6,{focus:"RED",feature:5})));
  assert.throws(()=>resolveShot(r,shot("submit",7,{feature:5,concealed:true})));
  resolveShot(r,shot("mix",7));
  resolveShot(r,shot("suspects",8,{feature:5}));
  assert.throws(()=>resolveShot(r,shot("suspects",8,{feature:13})));
  assert.throws(()=>resolveShot(r,shot("route",8,{feature:13,concealed:true})));
  resolveShot(r,shot("route",8,{feature:5,concealed:true}));
});

test("同じ人が手元に残した別の１枚だけを入れ替え、公開後の配置まで検算する",()=>{
  const data=structuredClone(r.positions[7]);
  const alt=shot("choice",8,{end:13,focus:"YELLOW",feature:5,replacement:13,alternate:
    [11,13,14,26].map(card=>({type:"place-card",card,destination:"up"}))});
  resolveShot(r,alt);
  resolveShot(r,{...alt,cards:[18],target:"up"});
  assert.throws(()=>resolveShot(r,{...alt,cards:[13],target:"up"}));
  assert.throws(()=>resolveShot(r,{...alt,cards:[5],target:"up"}));
  const out=variant(data,alt);
  assert.deepEqual(out.track.up,[11,13,14,26]);
  assert(out.hands.YELLOW.includes(5)&&!out.hands.YELLOW.includes(13));
  assert.deepEqual(data,r.positions[7]);
  assert.throws(()=>resolveShot(r,{...alt,replacement:21}));
  assert.throws(()=>resolveShot(r,{...alt,replacement:5}));
  assert.throws(()=>resolveShot(r,{...alt,focus:"BLUE"}));
  assert.throws(()=>resolveShot(r,{...alt,end:11}));
  assert.throws(()=>resolveShot(r,{...alt,end:14}));
  assert.throws(()=>resolveShot(r,{...alt,alternate:alt.alternate!.slice(0,2)}));
});

test("イベントで引いた瞬間と実行時の盤面を区別し、相談は同じ巡の原文だけを並べる",()=>{
  resolveShot(r,shot("draw",17));
  resolveShot(r,shot("eventChoice",21,{position:20}));
  assert.throws(()=>resolveShot(r,shot("eventChoice",21)));
  assert.throws(()=>resolveShot(r,shot("draw",19)));
  const mixed=shot("duo",6,{remarks:[{id:"GREEN",quote:"提案"},{id:"RED",quote:"提案します"}]});
  resolveShot(r,mixed);
  assert.throws(()=>resolveShot(r,{...mixed,turn:7}));
  assert.throws(()=>resolveShot(r,{...mixed,remarks:[mixed.remarks![0],{id:"RED",quote:"賛成"}]}));
  assert.throws(()=>resolveShot(r,shot("lesson",0,{lesson:"wolf",cue:2,text:"一人一枚"})));
  const list=shot("lesson",0,{lesson:"events",show:"rule",text:"１枚|抽選|交換"});
  resolveShot(r,list);
  assert.throws(()=>resolveShot(r,{...list,cue:1}));
});

test("シロクマを引いた時点と指名に使う時点の両方を確認する",async()=>{
  const {eventsInFilm}=await import("./film/audit.js");
  const shots=[shot("title",0),shot("draw",17),shot("event",19,{event:"shirokuma"})];
  assert.deepEqual(eventsInFilm(r,shots),{draws:[{turn:17,key:"shirokuma",index:1}],
    actions:[{turn:21,key:"shirokuma",index:2}]});
  shots[2].turn=17;
  assert.equal(eventsInFilm(r,shots).actions[0].index,-1);
});

test("公開した札だけを並べ、補充の照合ではイベントと未来の引き札を除く",()=>{
  resolveShot(r,shot("spread",8,{feature:5,target:"up"}));
  assert.throws(()=>resolveShot(r,shot("spread",8,{feature:13,target:"down"})));
  assert.throws(()=>resolveShot(r,shot("spread",8,{feature:5,target:"recycle"})));
  assert.deepEqual(drawnNumbers(r,17,"GREEN"),[30,2]);
  assert.deepEqual(drawnNumbers(r,18,"GREEN"),[30,2,19]);
  const receipt=shot("history",17,{focus:"GREEN",feature:11});
  resolveShot(r,receipt);
  assert.throws(()=>resolveShot(r,{...receipt,feature:19}));
  assert.throws(()=>resolveShot(r,{...receipt,feature:30,position:14}));
  assert.throws(()=>resolveShot(r,{...receipt,concealed:true}));
});

test("同じ１枚を左右の両方に置けるときだけ、本人の手札２枚への影響を比べる",()=>{
  assert.throws(()=>branches(r.positions[12]));
  const rep=buildReplay(mockMatch(3).record);
  const state=rep.positions[11];
  const fork=shot("fork",11,{focus:"RED",cards:[21,25]});
  resolveShot(rep,fork);
  const [up,down]=branches(state);
  assert.deepEqual(up.track,{up:[10,16,24],down:[],recycleBox:null});
  assert.deepEqual(down.track,{up:[10,16],down:[24],recycleBox:null});
  assert.equal(routes(up.track,21).up,false);
  assert.equal(routes(down.track,21).up,true);
  assert.deepEqual(state.track.up,[10,16]);
  assert.throws(()=>resolveShot(rep,{...fork,cards:[21,18]}));
  assert.throws(()=>resolveShot(rep,{...fork,cards:[21,21]}));
});

test("疑いを一覧にするときは投票前の同じ相談で名指しした発言を５席分使う",()=>{
  const rep=structuredClone(r);
  const entries=rep.rounds[27].replies.map((a,i)=>{
    const id=a.id;
    assert(isPiece(id));
    const suspect:Piece=id==="RED"?"BLUE":"RED";
    a.publicSpeech=rep.names[suspect]+"が気になる。"+i;
    return {id,suspect,quote:a.publicSpeech};
  });
  const view=shot("accusations",28,{accusations:entries});
  resolveShot(rep,view);
  assert.throws(()=>resolveShot(rep,{...view,turn:29}));
  assert.throws(()=>resolveShot(rep,{...view,accusations:entries.slice(1)}));
  entries[0].quote="気になる";
  assert.throws(()=>resolveShot(rep,view));
});
