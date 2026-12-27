import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { colorFixture, finishedFixture } from "./fixture.js";
import { atSeat } from "./decisions.js";
import { cardRows, groups } from "./film/contest/deck.js";
import { pillTransfers, receipts } from "./film/contest/conflict.js";
import { guideData } from "./film/contest/guide.js";
import { attemptedReturn, bulletHistory } from "./film/contest/shots.js";
import { contestCover, proofs } from "./film/contest/cover.js";
import { buildReplay } from "./replay.js";
import { game, parseAction, runtime } from "./game.js";
import { traces } from "./film/charts.js";
import { alignment, checkChapters, checkTimeline, labelBounds } from "./film/inspect.js";
import { effectTimes } from "./film/mix.js";
import { transfers } from "./film/contest/lessons.js";
import { drawing, playedCard } from "./film/props.js";
import { visualKey } from "./film/render.js";
import { actor, captionLines, colorTable, display, fps, muzzleTime, pieces, sourceText, subtitleLines, trustChange, type Shot } from "./film/script.js";
import { Paint } from "./film/paint.js";
import { piece } from "./film/piece.js";
import { readingFor, recipe, srt, timeline, voices } from "./film/voice.js";
import { waveform } from "../../core/film/voice.js";

test("札の中心を原点にして描く文字も、画面上の位置と大きさで検査する",()=>{
  const g=new Paint().g;
  g.translate(960,445);
  g.scale(.5,1);
  assert.deepEqual(labelBounds(g.getTransform(),-70,0,140,140),{
    left:925,right:995,top:375,bottom:515,px:70,
  });
  g.translate(2000,0);
  assert(labelBounds(g.getTransform(),-70,0,140,140).right>1920);
});

test("色駒は前作の原画なしで描画でき、5声とナレーションを区別する", () => {
  assert(colorTable([...pieces].reverse()));
  assert(!colorTable(["RED","RED","YELLOW","GREEN","PURPLE"]));
  assert(proofs.every(c => colorTable(c.order) && c.eyes.length === 5));
  assert.throws(() => contestCover({...proofs[0],order:["RED","RED","YELLOW","GREEN","PURPLE"]}));
  assert.equal(actor("RED"), "RED");
  assert.equal(display("REDとBLUE、YELLOWがGREENに。PURPLE、CREDIT"), "赤と青、黄が緑に。紫、CREDIT");
  assert.equal(new Set([...pieces.map(id => voices[id].style), voices.NARRATOR.style]).size, 6);
  const d = new Paint();
  for (const [i, id] of pieces.entries()) {
    const x = i * 140 + 80;
    piece(d, id, x, 180, 130, { mood: "angry", level: .8 });
    piece(d, id, x, 380, 130, { mood: "out" });
    assert.notDeepEqual(d.g.getImageData(x, 90, 4, 4).data, d.g.getImageData(x, 290, 4, 4).data);
    // 頭頂の上に飾りがなく、丸い輪郭が中央まで続く。
    assert(!d.g.getImageData(x-38, 48, 76, 14).data.some(Boolean));
    assert.equal(d.g.getImageData(x, 67, 1, 1).data[3],255);
  }
});

test("色駒の表示で同じ札をまとめても枚数を保ち、選択表示の後の着地音だけを鳴らす", () => {
  const r = buildReplay(colorFixture());
  for (const [i, p] of r.positions.entries()) for (const id of r.ids) {
    const seat = atSeat(r,i,id);
    const all = groups(seat).flatMap(c => Array<string>(c.count).fill(c.kind));
    assert.deepEqual(all.sort(),p.views[id].hand.map(c => c.kind).sort());
    assert.deepEqual(seat.gear,p.views[id].equipment[seat.me]);
  }
  assert.equal(sourceText(r, { event: 2, scene: "aside", text: "実は斧がある。", source: "privateComment" }),"GREEN");
  const drops = effectTimes(r,{ scene:"roll", event:4, text:"", effect:"wood" });
  assert.deepEqual(drops.map(n=>Math.round(n*1000)),[832,982,1132,1282,1432]);
});

test("公開・非公開の取り違えと、実際にない引用を検出", () => {
  const r = buildReplay(finishedFixture());
  const speech: Shot = { event: 2, scene: "table", text: "今日は雨だね。", source: "publicSpeech" };
  assert.equal(sourceText(r, speech), "RIGEL");
  assert.throws(() => sourceText(r, { ...speech, text: "今日は晴れだね。" }));
  assert.throws(() => sourceText(r, { ...speech, focus: "A" }));
  assert.throws(() => sourceText(r, { ...speech, source: "privateComment", text: "実は斧がある。" }));
  assert.equal(sourceText(r, { ...speech, scene: "aside", source: "privateComment", text: "実は斧がある。" }), "RIGEL");
  const before: Shot = { event: 2, scene: "aside", text: "実は斧がある。", source: "privateComment" };
  assert.equal(sourceText(r, { ...before, echo: { event: 2, text: "今日は雨" } }), "RIGEL");
  assert.throws(() => sourceText(r, { ...before, echo: { event: 2, text: "晴天" } }));
  assert.throws(() => sourceText(r, { ...before, echo: { event: 3, text: "今日は雨" } }));
  const line = "いかだが完成しても、配給のあとに飲み水と食料がもう一度必要になる。";
  assert.equal(subtitleLines(line).join(""), line);
});

test("４択を読む時間を変えると効果音も移動し、結果の前に終わるカットは拒否する",async () => {
  const r = buildReplay(colorFixture(true));
  const shot: Shot = { event:6, scene:"action", effect:"card", text:"", chooseAt:1.85, hold:3.5 };
  assert.equal(Math.round((effectTimes(r,shot)[0]+.267)*1000),2200);
  const engine = {version:"no-voice",synthesize:async () => Buffer.alloc(0)};
  assert.equal((await timeline(r,[shot],engine))[0].frames,105);
  await assert.rejects(timeline(r,[{...shot,hold:2}],engine),/結果を表示/);
  assert.throws(()=>sourceText(r,{...shot,scene:"table"}),/選択時刻/);
  const roll: Shot = {event:4,scene:"roll",effect:"wood",text:"",chooseAt:1.3};
  assert.equal(Math.round((effectTimes(r,roll)[0]+.038)*1000),1680);
});

test("解説中に強調する札はその局面で所持しているものに限定する", async ()=>{
  const r=buildReplay(colorFixture());
  const cue={id:"YELLOW",kind:"shell" as const,at:1.1};
  const shot: Shot={scene:"inventory",event:1,text:"",hold:3,highlights:[cue]};
  const engine={version:"no-voice",synthesize(){throw Error("音声不要")}};
  assert.equal((await timeline(r,[shot],engine))[0].highlights?.length,1);
  assert.throws(()=>sourceText(r,{...shot,highlights:[{...cue,id:"RED"}]}),/強調/);
  assert.throws(()=>sourceText(r,{...shot,highlights:[cue,{...cue,at:.5}]}),/強調/);
  assert.throws(()=>sourceText(r,{...shot,scene:"table"}),/強調/);
  await assert.rejects(timeline(r,[{...shot,hold:1.2}],engine),/強調/);
});

test("２人分の手札を並べる場合も、長い札に広い幅を割き、重複と折り返しで順番を保つ", () => {
  const seat = atSeat(buildReplay(colorFixture()),0,"GREEN");
  const [c] = seat.cards;
  seat.cards = [
    {...c, kind:"gun", name:"銃"}, {...c, kind:"game", name:"ボードゲーム"},
    {...c, kind:"shield", name:"トタン板"}, {...c, kind:"bullet", name:"弾丸"},
    {...c, kind:"bullet", name:"弾丸"}, {...c, kind:"dirty", name:"にごった水"},
  ];
  const rows = cardRows(seat,842,4);
  assert.equal(rows.length,2);
  assert.deepEqual(rows.flat().map(box => box.text),["銃","ボードゲーム","トタン板","弾丸×2","にごった水"]);
  assert(rows[0][1].w > rows[0][0].w);
  for (const row of rows) {
    let end = 0;
    for (const box of row) {
      assert.equal(box.x,end);
      end += box.w;
    }
    assert(end <= 842.001);
  }
});

test("収録時の誤読を避け、任意の改行指定でも字幕原文を保持する", () => {
  const text = "信頼度は、本人が申告した数字をそのまま使います。";
  assert.deepEqual(captionLines({ text }), ["信頼度は、本人が申告した", "数字をそのまま使います。"]);
  assert.equal(captionLines({ text, breakAfter: "信頼度は、" }).join(""), text);
  assert.throws(() => captionLines({ text, breakAfter: "信頼は" }));
  assert.equal(readingFor("７日目に得た分と、水２。"), "なのかめに得たぶんと、水2。");
  assert.equal(readingFor("黄の札、手札と切り札。"), "きいろのふだ、てふだときりふだ。");
  assert.equal(readingFor("明後日の山札からトタン板。丁か半か。"), "あさってのやまふだからトタンいた。ちょうか、はんか。");
});

test("札の使用前の手札と、伐採後の玉の記録からだけ演出を作る", () => {
  const replay = buildReplay(finishedFixture(true));
  const card = replay.timeline.findIndex(e => e.move?.type === "use");
  const chop = replay.timeline.findIndex(e => e.move?.type === "act" && e.move.action === "chop");
  assert.equal(playedCard(replay, card).name, "斧");
  assert.equal(drawing(replay, chop).balls.length, 5);
  assert.equal(drawing(replay, chop).gain, 6);
  assert.throws(() => playedCard(replay, chop));
  assert.throws(() => drawing(replay, card));
});

test("実際の票数と玉の数だけ効果音を置き、非公開の票は音にも出さない", () => {
  const replay = buildReplay(finishedFixture(true));
  const event = replay.timeline.findIndex(e => e.move?.type === "vote");
  const shot: Shot = { event, scene: "vote", text: "", label: "一斉開票", effect: "vote" };
  assert.throws(() => effectTimes(replay, shot), /開票前/);
  assert.deepEqual(effectTimes(replay, { ...shot, label: "" }), [0]);
  const full = effectTimes(replay, { ...shot, event: event + 4 });
  assert.deepEqual(full.map(t => Math.round((t + .15) * 30)), [0, 14, 27, 40, 53]);
  const chop = replay.timeline.findIndex(e => e.move?.type === "act" && e.move.action === "chop");
  const drop = effectTimes(replay, { event: chop, scene: "roll", text: "", effect: "wood" });
  assert.deepEqual(drop.map(t => Math.round((t + .038) * 1000)), [380, 530, 680, 830, 980]);
  assert.deepEqual(effectTimes(replay, { ...shot, effect: "none" }), []);
});

test("脱落者の札を通し番号で追い、手札キーが変わったあとの受取人・枚数を確かめる",()=>{
  const r=buildReplay(colorFixture());
  assert.deepEqual(receipts(r,35),[]);
  const gain=receipts(r,36);
  assert.deepEqual(gain.map(g=>[g.from,g.to,g.previous,g.acquired.cards.length,g.seat.cards.length]),[
    ["RED","YELLOW",4,2,6],["RED","PURPLE",4,2,6],
  ]);
  assert.deepEqual(gain.flatMap(g=>g.acquired.cards.map(c=>c.kind)).sort(),["coffee","key","pants","sandwich"]);
  assert.throws(()=>effectTimes(r,{event:36,scene:"shoot",text:"",effect:"report"}));
  const [sound]=effectTimes(r,{event:6,scene:"action",text:"",effect:"splash"});
  assert.equal(Math.round((sound+.061)*1000),840);
});

test("睡眠薬は渡した人ごとの残り枚数と、使った人の手札の増減を分ける",()=>{
  for(const n of [1,2,3]){
    const r=buildReplay(colorFixture());
    assert.equal(pillTransfers(r,36),undefined);
    r.positions.length=2;
    r.timeline.length=2;
    const before=r.positions[1].state;
    const [user,...others]=r.ids;
    const targets=others.slice(0,n);
    before.hands[0][0].kind="pills";
    for(let i=1;i<before.hands.length;i++)before.hands[i]=i<=n ? before.hands[i].slice(0,i) : [];
    const move=parseAction(before,user,"use "+before.hands[0][0].key+" play "+targets.join(" "));
    assert(move);
    const state=game.applyMove(before,move,user,runtime(r.draw));
    const position=r.positions.push({state,views:{}})-1;
    const event=r.timeline.push({stage:"play",turn:3,position,id:user,move,messages:[],trust:{}})-1;
    const change=pillTransfers(r,event)!;
    assert.equal(change.to,user);
    assert.equal(change.previous,4);
    assert.equal(change.now,3+n);
    assert.deepEqual(change.rows.map(x=>[x.from,x.previous,x.now]),targets.map((id,i)=>[id,i+1,i]));
    for(const [i,row] of change.rows.entries())assert(before.hands[i+1].some(k=>k.kind===row.card.kind));
  }
});

test("同じ巡の発砲で保留になった弾の譲渡と、実際に消費した弾の来歴を区別する", async () => {
  const r = buildReplay(colorFixture());
  const rng = runtime(r.draw);
  r.timeline.length = 2;
  r.positions.length = 2;
  const [first, victim, donor] = r.ids;
  r.positions[1].state.hands[0] = [{ kind:"gun", key:61, serial:61 }];
  const act = (id: string, turn: number, text: string) => {
    const before = r.positions.at(-1)!.state;
    const move = parseAction(before,id,text);
    assert(move);
    const state = game.applyMove(before,move,id,rng);
    const position = r.positions.push({ state, views:{} }) - 1;
    return r.timeline.push({ stage:"play", turn, position, id, move, messages:[], trust:{} }) - 1;
  };
  const handoff = act(donor,3,"give "+first+" 10");
  const passed = [{event:handoff,from:donor,to:first,cards:["bullet"]}];
  assert.deepEqual(transfers(r,handoff-1),[]);
  assert.deepEqual(transfers(r,handoff),passed);
  const received:Shot={event:handoff+1,scene:"duet",source:"publicSpeech",to:["BLUE"],text:"ありがとう",received:[handoff]};
  r.timeline.push({stage:"play",turn:4,position:r.timeline[handoff].position,id:first,
    reply:{id:first,at:4,publicSpeech:"ありがとう"},messages:[],trust:{}});
  assert.equal(sourceText(r,received),first);
  assert.throws(()=>sourceText(r,{...received,to:["RED"]}),/受け取った/);
  assert.throws(()=>sourceText(r,{...received,received:[handoff,handoff]}),/受け取った/);
  r.timeline.pop();
  const card: Shot = {event:handoff,scene:"exchange",text:"",effect:"card",hold:3,flipAt:1.7};
  const engine = {version:"no-voice",synthesize(){throw Error("音声不要")}};
  const [gift]=await timeline(r,[card],engine);
  assert.equal(Math.round((effectTimes(r,gift)[0]+.267)*fps),51);
  const [cue]=guideData(r,[{...gift,start:90}]).cues;
  assert.equal(cue.flip,4.7);
  assert.equal(cue.p,r.timeline[handoff].position);
  await assert.rejects(timeline(r,[{...card,hold:2}],engine),/札の表示/);
  assert.throws(()=>sourceText(r,{...card,event:1}),/札を開く/);
  assert.throws(()=>sourceText(r,{...card,flipAt:-1}),/札を開く/);
  const reply = { id:victim, action:"give "+first+" 7", publicSpeech:"返すよ。", at:4 };
  r.timeline.push({ stage:"play", turn:4, position:2, id:victim, reply, messages:[], trust:{} });
  const shot = act(first,4,"use 61 shoot "+victim);
  act(victim,5,"takeHit");
  const firing: Shot = {event:shot,scene:"shoot",text:"",effect:"report"};
  const [clip] = await timeline(r,[firing],{version:"no-voice",synthesize(){throw Error("音声不要")}});
  const onset = effectTimes(r,firing)[0]+.225;
  assert.equal(Math.round(onset*fps),Math.round(muzzleTime*fps));
  assert.equal(clip.lead-Math.round(onset*fps),9);
  assert.deepEqual(attemptedReturn(r,shot),{from:victim,to:first,turn:4});
  assert.deepEqual(transfers(r,shot+1),passed);
  assert.deepEqual(bulletHistory(r,shot-1),[]);
  assert.deepEqual(bulletHistory(r,shot),[{event:shot,route:[donor,first],obtained:0,target:victim,result:"判定前"}]);
  assert.equal(bulletHistory(r,shot+1)[0].result,"脱落");
  reply.action = "give "+first+" 8";
  assert.throws(()=>attemptedReturn(r,shot),/未実行/);
  reply.action = "give "+first+" 7";
  r.timeline[shot-1].turn--;
  assert.throws(()=>attemptedReturn(r,shot),/未実行/);
  assert.throws(()=>attemptedReturn(r,shot+1),/発砲/);
});

test("水晶玉の人が投じた最後の票にだけ音を付け、既に見た他の人の票は読み直さない",()=>{
  const r=buildReplay(colorFixture());
  const event=35, e=r.timeline[event];
  const pre=r.positions[e.position-1].state.board;
  const b=r.positions[e.position].state.board;
  pre.phase="crystal";
  pre.ballot!.crystal=b.ballot!.crystal=r.ids.indexOf(e.id!);
  for (const i of pre.ballot!.submitted) pre.ballot!.revealed[i]=b.ballot!.revealed[i];
  const audio: Shot={scene:"vote",label:"一斉開票",text:"",event,effect:"vote"};
  assert.equal(effectTimes(r,{...audio,event:34}).length,4);
  assert.deepEqual(effectTimes(r,audio),[1.05]);
  pre.ballot!.crystal=0;
  assert.throws(()=>effectTimes(r,audio));
});

test("6声の識別、PCM長、部分変更時の再利用、字幕と次の声の間隔", async t => {
  const temp = mkdtempSync(join(tmpdir(), "bodo-sound-"));
  t.after(() => rmSync(temp, { recursive: true }));
  assert.equal(new Set(Object.values(voices).map(v => v.style)).size, 6);
  const shot: Shot = { scene: "title", event: 0, text: "水を集める。" };
  assert.notDeepEqual(recipe(shot, "VEGA"), recipe({ ...shot, source: "privateComment" }, "VEGA"));
  let calls = 0;
  const wav = Buffer.alloc(44 + 96000, 5);
  wav.write("fmt ", 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22); wav.writeUInt32LE(48000, 24); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(96000, 40);
  assert.throws(() => waveform(Buffer.alloc(44)));
  const engine = { version: "fake", async synthesize() { calls++; return wav; } };
  const clips = await timeline(buildReplay(finishedFixture()), [shot, shot, { ...shot, reading: "みずをあつめる。" }], engine, temp);
  assert.equal(calls, 2);
  assert.equal(clips[0].voiceFrames, 30);
  assert.deepEqual(visualKey(clips[0]), visualKey({ ...clips[0], start: 30, chapter: "変更", music: "tide" }));
  assert.notDeepEqual(visualKey(clips[0]), visualKey({ ...clips[0], frames: 31 }));
  assert.notDeepEqual(visualKey(clips[0]), visualKey({ ...clips[0], amplitude: [0, .5, .8] }));
  assert(clips[0].start + clips[0].lead + 30 < clips[1].start);
  assert.match(srt(clips), /00:00:00,100 --> 00:00:01,100/);
  const replay = buildReplay(finishedFixture());
  assert.equal(checkTimeline(replay, clips, srt(clips)), 126);
  const withChapter = clips.map((clip, i) => i === 1 ? { ...clip, chapter: "次の章" } : clip);
  const embedded = [
    { start_time: "0", end_time: "1.400", tags: { title: "オープニング" } },
    { start_time: "1.400", end_time: "4.200", tags: { title: "次の章" } },
  ];
  const list = "00:00 オープニング\n00:01 次の章\n";
  assert.equal(checkChapters(withChapter, embedded, list), 2);
  assert.throws(() => checkChapters(withChapter, embedded, list.slice(1)));
  assert.throws(() => checkChapters(withChapter, embedded.slice(1), list));
  embedded[1].start_time = "1.435";
  assert.throws(() => checkChapters(withChapter, embedded, list));
  const together = replay.timeline.push({ ...replay.timeline[2], id: "B",
    reply: { id: "B", at: 2, publicSpeech: "今日は雨だね。残念。" } }) - 1;
  const shot2: Shot = { event: 2, scene: "duet", text: "今日は雨だね。", source: "publicSpeech", together, partner: "B" };
  const pair = await timeline(replay, [shot2], engine, temp);
  assert.equal(pair[0].second?.speaker, "SIRIUS");
  assert.notEqual(pair[0].audio, pair[0].second?.audio);
  assert.equal(checkTimeline(replay, pair, srt(pair)), pair[0].frames);
  assert.throws(() => checkTimeline(replay, [{ ...pair[0], second: undefined }], srt(pair)));
  assert.throws(() => sourceText(replay, { ...shot2, partner: "A" }));
  assert.throws(() => sourceText(replay, { ...shot2, together: 2, partner: "D" }));
  replay.timeline[together].turn++;
  assert.throws(() => sourceText(replay, shot2));
  assert.throws(() => checkTimeline(replay, clips, srt(clips).slice(2)));
  clips[2].start--;
  assert.throws(() => checkTimeline(replay, clips, srt(clips)));
});

test("独立に復号した波形と元音声を照合し、80ミリ秒のずれを検出", () => {
  const voice = Int16Array.from({ length: 48000 }, (_, n) =>
    Math.round(1800 * (1 + Math.sin(n ** 1.4 / 27000)) * Math.sin(n / 55)));
  const decoded = new Int16Array(96000);
  decoded.set(voice, 24000 + 3840);
  const measured = alignment(voice, decoded, 24000);
  assert.equal(measured.lagMs, 80);
  assert.equal(measured.correlation, 1);
});

test("信頼度は本人が申告した時だけ記録し、将来の更新や未申告を補わない", () => {
  const r = buildReplay(finishedFixture());
  const first = r.timeline.findIndex(e => e.reply?.trust?.A === 70);
  const event = r.timeline.findIndex((e, i) => i > first && e.id === "D" && e.stage === "play");
  r.timeline[event].reply = { id: "D", at: 1, trust: { A: 0, B: 48 } };
  const previous = traces(r, first, "D");
  assert.deepEqual(previous.find(row => row.id === "A")?.values, [{ turn: r.timeline[first].turn, value: 70 }]);
  assert.deepEqual(previous.find(row => row.id === "B")?.values, []);
  const now = traces(r, event, "D");
  assert.equal(now.find(row => row.id === "A")?.values.at(-1)?.value, 0);
  assert.equal(now.find(row => row.id === "B")?.values.at(-1)?.value, 48);
  const highlight: Shot = { scene: "history", event, focus: "D", text: "",
    change: { event, target: "A", label: "投票の前" } };
  assert.deepEqual(trustChange(r, highlight), { target: "A", label: "投票の前",
    turn: r.timeline[event].turn, before: 70, after: 0 });
  assert.throws(() => sourceText(r, { ...highlight, event: first }));
  assert.throws(() => sourceText(r, { ...highlight, focus: "E" }));
  assert.throws(() => sourceText(r, { ...highlight, change: { event, target: "B", label: "初回" } }));
  assert.throws(() => sourceText(r, { event, scene: "ledger", text: "まだ途中" }));
  assert.throws(() => sourceText(r, { event, scene: "polls", text: "開票前" }));
  assert.throws(() => sourceText(r, { event, scene: "aside", text: "無出典" }));
});
