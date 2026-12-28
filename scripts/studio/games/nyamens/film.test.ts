import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { Piece } from "../../core/film/cast.js";
import { mockMatch } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { checkTurnIntro, coverage } from "./film/audit.js";
import { makeCues, remaining, resolveShot, speechText, timings, trial, trialVote, type Shot } from "./film/script.js";

const r=buildReplay(mockMatch(1).record);
const first=r.ids[0] as Piece;
const find=(type:string)=>r.rounds.findIndex(row=>row.steps[0]?.move.type===type)+1;
const vote=find("vote");
const cut=(scene:Shot["scene"],turn:number,extra:Partial<Shot>={}):Shot=>({scene,turn,text:"",...extra});

test("通常の手番を先に説明し、出目３の図解を実戦の出目として数えない",()=>{
  const lessons=[
    cut("lesson",0,{lesson:"flow",text:"交代|振る"}),
    cut("lesson",0,{lesson:"dice",show:"rule",text:"２から５|みんなで合計"}),
    cut("lesson",0,{lesson:"share",text:"紫が２枚|黄が１枚|ほかはパス"}),
    cut("lesson",0,{lesson:"repair",text:"混ぜて公開|当番が置く|補充して交代"}),
    cut("lesson",0,{lesson:"special",text:"１と６|カードを出さない"}),
  ];
  for(const s of lessons){
    resolveShot(r,s);
    if(s.lesson==="dice")continue;
    assert.throws(()=>resolveShot(r,{...s,turn:find("roll-dice")}),/実戦/);
    assert.throws(()=>resolveShot(r,{...s,text:"１つの字幕"}),/切り替え/);
  }
  const baseline=coverage(r,[cut("title",0)]);
  const intro=coverage(r,[cut("title",0),...lessons]);
  assert.deepEqual(intro.actions,baseline.actions);
  checkTurnIntro([...intro.lessons,"box","extra"]);
  for(const key of ["box","extra","special"] as const)
    assert.throws(()=>checkTurnIntro(["flow",key,"dice"]),/２～５/);
  checkTurnIntro(["events","wolf"]);
  const up=cut("lesson",0,{lesson:"up",show:"rule",text:"箱|アップ|２、４、18",cue:2});
  resolveShot(r,up);
  assert.throws(()=>resolveShot(r,{...up,cue:1}),/箱の位置/);
});

test("発言の出典と時点を守り、手札・役職・未開票の票を先に表示しない",()=>{
  const turn=r.rounds.findIndex(row=>row.stage==="talk")+1;
  const c=cut("close",turn,{speaker:first,source:"publicSpeech",text:"提案|します。",together:true});
  assert.equal(resolveShot(r,c).position,turn-1);
  assert.throws(()=>resolveShot(r,{...c,position:turn}),/未来/);
  assert.throws(()=>resolveShot(r,{...c,text:"提案しません"}),/原文/);
  assert.throws(()=>resolveShot(r,{...c,source:"privateComment"}),/原文/);
  assert.throws(()=>resolveShot(r,{...c,address:[r.ids[1] as Piece]}),/呼びかけ/);
  assert.throws(()=>resolveShot(r,cut("roles",vote-1)));
  assert.throws(()=>resolveShot(r,cut("ballot",vote-1,{opened:1})));
  assert.throws(()=>resolveShot(r,cut("hand",0,{focus:first,feature:r.positions[0].hands[r.ids[1]][0]})));
  const interview=r.rounds.findIndex(row=>row.stage==="interview")+1;
  const review=cut("close",interview,{speaker:first,source:"review",answer:1,text:first+"への取材1"});
  assert.equal(resolveShot(r,review).stage,"interview");
  assert.throws(()=>resolveShot(r,{...review,answer:0}));
});

test("同じ公開札の合法な別案だけを比較し、対戦記録を変更しない",()=>{
  const turn=find("place-card");
  const m=r.rounds[turn-1].steps[0].move;
  assert(m.type==="place-card");
  const before=r.positions[turn-1], original=structuredClone(before);
  assert.deepEqual(trial(before,[m]),r.positions[turn]);
  assert.throws(()=>trial(before,[m,m]),/別案/);
  assert.deepEqual(before,original);
  assert.throws(()=>resolveShot(r,cut("place",turn-1,{end:turn})));
  assert.throws(()=>resolveShot(r,cut("roll",turn)));
  assert.throws(()=>resolveShot(r,cut("risk",turn-1,{feature:31})));
  const opening=find("confirm-submission");
  assert.equal(resolveShot(r,cut("case",opening,{show:"owners"})).position,opening);
  assert.throws(()=>resolveShot(r,cut("case",opening+1,{show:"owners"})));
});

test("山札が残る間は残りの数字を表示しない。空なら公開情報と一致することを検査する",()=>{
  const s=structuredClone(r.positions[0]);
  assert.throws(()=>remaining(s),/山札/);
  s.track.up=s.drawPile.filter((n):n is number=>typeof n==="number");
  s.drawPile=[];
  assert.deepEqual(remaining(s),Object.values(s.hands).flat().sort((a,b)=>a-b));
  s.track.up.pop();
  assert.throws(()=>remaining(s));
});

test("最後の１票を変えた検算を実際の開票に数えない。予告も本編の配置を補わない",()=>{
  const snap=structuredClone(r.positions[vote]);
  const alternate=trialVote(r,vote,"none");
  assert.equal(alternate.votes?.[r.ids.at(-1)!],"none");
  assert.deepEqual(r.positions[vote],snap);
  const t=find("place-card");
  const list=[cut("place",t),cut("title",0),cut("ballot",vote,{opened:5,assume:"none",show:"result"}),
    cut("roles",vote),cut("result",vote)];
  assert(coverage(r,list).summary.missing.includes(t));
  assert.equal(coverage(r,list).summary.shown,0);
  list.splice(2,0,cut("place",t),cut("ballot",vote,{opened:5}));
  assert.equal(coverage(r,list).summary.shown,5);
  assert(!coverage(r,list).summary.missing.includes(t));
});

test("出目・公開・開票前の読み上げを検出し、配置数と効果音・字幕を同期する",()=>{
  for(const scene of ["open","roll","swap","roles","ballot"] as const){
    assert.throws(()=>timings(cut(scene,1,{text:"結果",lead:0,opened:1})),/先出し/);
  }
  const t=timings(cut("place",5,{end:7,pace:1}));
  assert.deepEqual(t.sounds.map(a=>a.frame),[19,49,79]);
  const s=cut("close",1,{text:"下って言ったのに。|箱は空。",cutFrames:[35]});
  assert.deepEqual(makeCues(s,5,Array(70).fill(1)).map(c=>[c.begin,c.end]),[[5,40],[40,75]]);
  assert.throws(()=>makeCues({...s,cutFrames:[71]},5,Array(70).fill(1)));
  assert.equal(speechText(s.text),"したって言ったのに。箱はから。");
  assert.equal(speechText("黄は無投票。"),"きいろは、むとうひょう。");
});
