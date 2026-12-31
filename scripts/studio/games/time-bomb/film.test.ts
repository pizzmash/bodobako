import assert from "node:assert/strict";
import { test } from "node:test";
import type { Piece } from "../../core/film/cast.js";
import { timedCues } from "../../core/film/subtitle.js";
import { finish } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { cover } from "./film/thumbnail.js";
import { fiveCuts } from "./film/example.js";
import { compile, program, recordHash, validate } from "./film/program.js";
import { coverage, displayedRound, handNumber, resolveShot, revealFrame, snipFrame, timing, type Shot } from "./film/script.js";
import { voiceText } from "./film/speech.js";

const replay=buildReplay(finish("時間切れ"));
const t=replay.cuts[0], last=replay.cuts.at(-1)!;
const from=replay.positions[0].board.cutterId as Piece;
const to=replay.positions[t].board.cutterId as Piece;
const quote:Shot={scene:"choice",speaker:from,source:"publicSpeech",text:"切るよ。",turn:t};

test("本人の切断前の発言を照合し、他席・未来の手・存在しない取材の抜粋を拒否",()=>{
  assert.equal(resolveShot(replay,quote).position,t-1);
  for(const change of [{speaker:to},{text:"違う言葉"},{source:"review" as const,answer:0},{position:t},{turn:0}])
    assert.throws(()=>resolveShot(replay,{...quote,...change}));
  assert.throws(()=>resolveShot(replay,{scene:"roles",turn:1,text:""}));
  assert.throws(()=>resolveShot(replay,{scene:"pass",turn:last,text:""}));
  assert.throws(()=>resolveShot(replay,{scene:"deal",turn:t,text:""}));
});

test("連続した全切断と登場人物を検算し、宣言の後、判定でだけ字幕と音を開く",()=>{
  const cut:Shot={scene:"cut",turn:t,text:"空振り。",suspense:1.4};
  const {sounds,lead}=timing(replay,cut);
  assert.equal(sounds[0].frame,snipFrame(cut));
  assert.equal(sounds[0].effect,"snip");
  assert(lead>=revealFrame(cut));
  assert.throws(()=>timing(replay,{...cut,lead:.1}));
  const shots:Shot[]=[
    ...replay.ids.map(id=>({scene:"talk" as const,speaker:id as Piece,turn:1,source:"publicSpeech" as const,text:"テスト"})),
    ...replay.cuts.map(turn=>({...cut,turn})),
    {scene:"result",turn:last,text:"時間切れ。"},{scene:"roles",turn:last,text:"正体は？"},
  ];
  assert.equal(coverage(replay,shots).cuts.length,20);
  assert.throws(()=>coverage(replay,shots.slice(1)));
  assert.throws(()=>coverage(replay,shots.filter(s=>s.turn!==t)));
  assert.throws(()=>coverage(replay,[...shots.slice(0,5),{scene:"lineup",turn:t,text:""},...shots.slice(5)]));
  assert.throws(()=>coverage(replay,[...shots.slice(0,-2),shots.at(-1)!,shots.at(-2)!]));
});

test("カードの読みと字幕を分け、文節の境目を音声の休止に揃える",()=>{
  assert.equal(voiceText("手札は５枚。|勝ち。"),"てふだはごまい。かち。");
  assert.equal(voiceText("黄の伏せ札。"),"きいろのふせふだ。");
  const amp=new Array(95).fill(.6);
  amp.fill(0,52,55);
  const cues=timedCues("テスト。|テスト。",4,amp);
  assert.deepEqual(cues.map(c=>[c.begin,c.end]),[[4,57],[57,99]]);
  assert.throws(()=>timedCues("あ|い",4,amp,[1]));
  assert.throws(()=>timedCues("あ|い",4,amp,[60,65]));
});

test("5回目の判定でラウンド表示を進めず、配り直してから切り替える", () => {
  for (const i of [1, 2, 3]) {
    const turn = replay.cuts[i*5-1];
    assert.equal(displayedRound(replay, {scene:"cut", turn, position:turn}), i);
    assert.equal(displayedRound(replay, {scene:"deal", turn, position:turn}), i+1);
    assert.equal(handNumber(replay,{scene:"cut",turn}),5);
    assert.equal(handNumber(replay,{scene:"choice",turn:replay.cuts[i*5]}),1);
    assert.equal(handNumber(replay,{scene:"deal",turn}),undefined);
  }
});

test("説明用の切断と実際の発言・切断を分ける",()=>{
  const how:Shot={scene:"how",turn:0,text:"１枚切ります。",suspense:3};
  assert.deepEqual(timing(replay,how).sounds,[{effect:"snip",frame:90}]);
  assert(timing(replay,how).min>snipFrame(how));
  assert.throws(()=>timing(replay,{...how,suspense:.2}));
  const example:Shot={scene:"example",example:"hit",turn:0,text:"解除！",suspense:.6};
  assert.deepEqual(timing(replay,example).sounds,[
    {effect:"snip",frame:snipFrame(example)}, {effect:"signal",frame:revealFrame(example)+1},
  ]);
  assert.equal(resolveShot(replay,example).position,0);
  assert(timing(replay,example).lead>revealFrame(example));
  assert.throws(()=>timing(replay,{...example,example:"miss",lead:.12}));
  assert.throws(()=>resolveShot(replay,{...example,turn:t}));
  assert.throws(()=>resolveShot(replay,{...example,example:undefined}));
  assert.throws(()=>resolveShot(replay,{...quote,example:"pass"}));
  assert.throws(()=>resolveShot(replay,{...quote,scene:"match"}));
  assert.throws(()=>resolveShot(replay,{...quote,gameNo:2} as Shot));
});

test("遊び方の５手は初めの２枚に３枚を足し、切った人を次の字幕で順に示す", () => {
  const cues = timedCues("空振りも数えて、|５人合わせて５回で１ラウンド。|１人１回ずつとは限りません。",
    3, new Array(158).fill(.6), [34, 99]);
  const turns = fiveCuts({ frames: 170, cues });
  assert.deepEqual(turns.map(t => t.cutter), ["RED", "BLUE", "RED", "BLUE", "RED"]);
  assert.deepEqual(turns.slice(0, 2).map(t => t.appear), [0, 0]);
  assert.equal(turns[2].appear, cues[1].begin);
  assert.equal(turns[0].label, cues[2].begin);
  assert(turns[4].appear < turns[0].label && turns[4].label + 10 < cues[2].end);
  for (let i = 1; i < turns.length; i++) {
    assert(turns[i - 1].label < turns[i].label);
    if (i > 1) assert(turns[i - 1].appear < turns[i].appear);
  }
});

test("全て空振りという申告は解除０枚。手札の枚数をそのまま足さない",()=>{
  const r=structuredClone(replay);
  r.rounds[0].replies.forEach((p,i)=>p.publicSpeech=i===0?"５枚ともし〜ん。":"解除１枚。");
  const s:Shot={scene:"claims",turn:2,text:"４枚。",declared:[0,1,1,1,1]};
  assert.doesNotThrow(()=>resolveShot(r,s));
  assert.throws(()=>resolveShot(r,{...s,declared:[5,1,1,1,1]}));
  r.rounds[0].replies[0].publicSpeech="残り３枚ともし〜ん。";
  assert.throws(()=>resolveShot(r,s));
});

test("連戦はそれぞれの全手を検証し、手番番号を保って時間だけをつなぐ",async()=>{
  const original=finish("爆発"), firstReplay=buildReplay(original);
  const shots=(r:typeof replay): Shot[]=>[
    ...r.ids.map(id=>({scene:"talk" as const,turn:1,text:"テスト",speaker:id as Piece,source:"publicSpeech" as const})),
    ...r.cuts.map(turn=>({scene:"cut" as const,turn,text:""})),
    {scene:"result",turn:r.cuts.at(-1)!,text:""},{scene:"roles",turn:r.cuts.at(-1)!,text:""},
  ];
  const first=shots(firstReplay),second=shots(replay);
  const edit={firstRecording:"one",first,second};
  const read=(name:string)=>{assert.equal(name,"one");return original;};
  const games=program("two",replay,edit,read);
  const checks=validate(games);
  assert("games" in checks);
  assert.equal(checks.games[0].cuts.length,firstReplay.cuts.length);
  assert.equal(checks.games[1].cuts[0],first.length+5);
  assert.equal(checks.games[1].cuts.length,20);
  assert.throws(()=>validate(program("two",replay,{...edit,first:second},read)));
  assert.throws(()=>validate(program("two",replay,{...edit,second:first},read)));
  for(const firstRecording of ["../one","two",""]) {
    assert.throws(()=>program("two",replay,{...edit,firstRecording},read),/別の収録名/);
  }
  assert.throws(()=>program("two",firstReplay,edit,read),/重複/);
  const single=program("two",replay,second,read);
  assert.notEqual(recordHash(games),recordHash(single));
  const engine={version:"no-speech",synthesize:async():Promise<Buffer>=>{throw Error("no speech");}};
  const excerpt=program("two",replay,{...edit,first:first.slice(-3),second:second.slice(5,6)},read);
  const clips=await compile(excerpt,engine);
  assert.deepEqual(clips.map(c=>c.gameNo),[1,1,1,2]);
  assert.equal(clips[3].turn,t);
  assert.equal(clips[3].start,clips[2].start+clips[2].frames);
  assert.equal(clips[3].sounds.length,1);
  const solo=await compile(program("two",replay,second.slice(5,6),read),engine);
  assert.equal(solo[0].gameNo,undefined);
});

test("表紙の３場面は16対9で、旧形式の表紙も引き続き使える", () => {
  for (const scene of ["choice", "trust", "cut"] as const) {
    const canvas = cover(replay, { scene });
    assert.deepEqual([canvas.width, canvas.height], [1920, 1080]);
  }
  assert.equal(cover(replay, { title: "解除か", question: "爆弾か？" }).width, 3840);
  assert.throws(() => cover(replay, JSON.parse('{"scene":"unknown"}')), /未対応/);
});
