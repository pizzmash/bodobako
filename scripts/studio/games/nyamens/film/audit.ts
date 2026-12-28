import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { digest } from "../../../core/digest.js";
import { bandHeight, bandReference, compareBand, grayBlocks, inspectBand } from "../../../core/film/caption-audit.js";
import { H,W } from "../../../core/film/paint.js";
import { inspectMedia } from "../../../core/film/inspect.js";
import { nemo } from "../../../core/film/voice.js";
import type { Replay } from "../replay.js";
import { Director } from "./director.js";
import { artwork } from "./art.js";
import { visualVersion } from "./render.js";
import { type Shot, type Clip, contact, readings, stepLength, subtitles, timeline, trial, trialVote } from "./script.js";

// 重複する予告や「もしも」のカットを含めず、本編だけで実際の判定を追えるか調べる。
export function coverage(r: Replay, edit: Shot[]) {
  const start=edit.findIndex(s=>s.scene==="title");
  const spans=edit.flatMap((c,index)=>{
    if(index<start || c.alternate || c.assume || !["open","roll","place","swap"].includes(c.scene))return [];
    return Array.from({length:(c.end??c.turn)-c.turn+1},(_,i)=>({turn:c.turn+i,index,scene:c.scene}));
  });
  const expected=r.rounds.flatMap((row,i)=>{
    const type=row.steps[0]?.move.type;
    if (!type) return [];
    const scene=type==="roll-dice"?"roll":type==="place-card"?"place":type==="tuning-swap"?"swap":
      type==="confirm-submission" || type==="shirokuma-target"?"open":null;
    return scene?[{turn:i+1,type,scene}]:[];
  });
  let cursor=-1;
  const actions=expected.map(entry=>{
    const next=spans.findIndex((v,i)=>i>cursor && v.turn===entry.turn && v.scene===entry.scene);
    if(next!==-1)cursor=next;
    return {...entry,index:spans[next]?.index??-1};
  });
  const openings=edit.flatMap((c,index)=>c.scene==="ballot" && !c.assume && c.show!=="rule" && c.opened ?
    [{index,opened:c.opened}]:[]);
  const roles=edit.findIndex(c=>c.scene==="roles");
  const result=edit.findIndex(c=>c.scene==="result");
  const missing=actions.filter(v=>v.index<0).map(v=>v.turn);
  const disclosed=edit.findIndex(c=>c.show==="owners" || c.source==="review" || r.rounds[c.turn-1]?.stage==="salon");
  const vote=r.rounds.find(row=>row.stage==="vote");
  const votes=vote?.steps.length??0;
  const shown=Math.max(0,...openings.filter(a=>a.index<roles).map(a=>a.opened));
  const hypotheticals=edit.flatMap((c,index)=>{
    const state=c.alternate?trial(r.positions[c.turn-1],c.alternate):c.assume?trialVote(r,c.turn,c.assume):null;
    return state?[{index,turn:c.turn,phase:state.phase,track:state.track,result:state.result,votes:state.votes}]:[];
  });
  const omitted=r.ids.filter(id=>!edit.some(c=>c.speaker===id && c.source==="publicSpeech"));
  const summary={actions:actions.length,rolls:actions.filter(a=>a.scene==="roll").length,
    placements:actions.filter(a=>a.scene==="place").length,exchanges:actions.filter(a=>a.scene==="swap").length,
    missing,votes,shown,roles,result,omitted,earlyDisclosure:disclosed>=0 && disclosed<roles};
  return {summary,actions,openings,hypotheticals};
}

export async function audit(r: Replay, name: string, mode?:string) {
  if(mode && mode!=="sample")throw Error("試写は sample、本編は引数なしで指定してください");
  const draft=mode==="sample",root=".studio/"+name;
  const source=draft?"sample.json":"edit.json", base=root+(draft?"/sample":"");
  const folder=base+"/film", qc=base+"/qc";
  mkdirSync(qc,{recursive:true,mode:0o700});
  const read=(file:string)=>readFileSync(file,"utf8");
  const save=(key:string,v:unknown)=>writeFileSync(qc+"/"+key+".json",JSON.stringify(v,null,2)+"\n",{mode:0o600});
  const edit: Shot[]=JSON.parse(read(root+"/"+source));
  const clips: Clip[]=JSON.parse(read(folder+"/timeline.json"));
  const render=JSON.parse(read(folder+"/render.json"));
  assert.equal(render.edit,digest(edit),"台本変更後に再描画してください");
  assert.equal(render.record,digest(r),"対戦記録が異なります");
  assert.equal(render.version,visualVersion(root,r),"描画コードまたは図版が変わっています");
  assert.equal(render.timeline,digest(clips),"別の版のタイムラインです");
  const versions={...nemo(),synthesize:async():Promise<Buffer>=>{throw Error("使用した声のキャッシュがありません");}};
  assert.equal(digest(await timeline(r,edit,versions)),digest(clips),"台本・発言・録音・字幕の不一致");
  assert.equal(read(folder+"/subtitles.srt"),subtitles(clips),"SRT の字幕と映像の不一致");
  assert.equal(read(folder+"/readings.tsv"),readings(clips),"発言と読みの対応表を確認してください");
  const last=clips.at(-1)!;
  assert.equal(render.frames,last.start+last.frames);
  const cover=coverage(r,edit);
  save("coverage",cover);
  if(!draft){
    assert.equal(digest(JSON.parse(read(root+"/replay/replay.json"))),digest(r),"再生ファイルが古くなっています");
    const {missing,votes,shown,roles,result,omitted,earlyDisclosure}=cover.summary;
    assert(!missing.length && votes===shown && roles>=0 && roles<result && !omitted.length && !earlyDisclosure,
      "本編の省略箇所と役職の開示順を確認してください");
    console.log("ゲームの判定",cover.summary);
  }
  const director=new Director(r,await artwork(root));
  const refs=clips.map(c=>c.cues.map(q=>{
    director.frame(c,q.begin);
    return bandReference(q,director.d.g.getImageData(0,H-bandHeight,W,bandHeight).data);
  }));
  const minCaption=director.d.minCaption;
  const report=inspectMedia(clips.map(c=>({...c,event:c.turn,together:undefined})),render.frames,refs.flat().length,folder);
  // 発言の代表画像に加え、札が列に到達する瞬間、出目と開票の確定時も比較する。
  const samples=clips.map(c=>{
    const marks=new Set(c.cues.map(q=>Math.floor((q.begin+q.end)/2)));
    marks.add(Math.floor(c.frames*.7));
    if(c.scene==="place"){
      const step=stepLength(c);
      for(let j=0;j<=(c.end??c.turn)-c.turn;j++)marks.add(j*step+contact(step));
    }
    if(["roll","swap","open","ballot","roles"].includes(c.scene)){
      marks.add(0);
      for(const a of c.sounds)marks.add(a.frame);
    }
    return marks;
  });
  const frames:{index:number;local:number;frame:number;match:number}[]=[];
  const {motion,...band}=await inspectBand(clips,refs,folder+"/movie.mp4",(index,local,pixels)=>{
    if(!samples[index].has(local))return;
    const c=clips[index];
    director.frame(c,local);
    const target=grayBlocks(director.d.g.getImageData(0,0,W,H).data);
    frames.push({index,local,frame:c.start+local,match:+compareBand(pixels,target).toFixed(6)});
  });
  const minFrame=Math.min(...frames.map(row=>row.match));
  assert.equal(frames.length,samples.reduce((n,s)=>n+s.size,0));
  save("frames",{minFrame,frames});
  console.log("台本からの再描画と比較",frames.length,"フレーム、最低相関",minFrame);
  save("motion",motion);
  save("captions",band);
  const {truePeak,review,events}=report.summary;
  const ok=!(band.problems.length || review.length || events.length || truePeak> -1 || minCaption<56 || minFrame<.975);
  const assets=["movie.mp4","subtitles.srt","render.json","timeline.json","readings.tsv","sounds.json"]
    .map(k=>"film/"+k).concat(["chapters.txt",...(draft?[]:["edit.json","record.json"])]);
  const files=Object.fromEntries(assets.map(key=>[key,createHash("sha256").update(readFileSync(base+"/"+key)).digest("hex")]));
  save("report",{...report,ok,minCaption,files});
  console.log("全フレーム",band,"最小字幕",minCaption,"px","逆戻り候補",motion.candidates.length,"大きな変化",motion.jumps.length);
  console.log("音量・同期",report.summary);
  if (!ok) process.exitCode=1;
}
