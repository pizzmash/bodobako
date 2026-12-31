import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { digest } from "../../../core/digest.js";
import { bandHeight, bandReference, compareBand, grayBlocks, inspectBand } from "../../../core/film/caption-audit.js";
import { chapters } from "../../../core/film/chapters.js";
import { loadFonts } from "../../../core/film/fonts.js";
import { fps } from "../../../core/film/format.js";
import { inspectMedia } from "../../../core/film/inspect.js";
import { H, W } from "../../../core/film/paint.js";
import { nemo } from "../../../core/film/voice.js";
import type { Replay } from "../replay.js";
import { Director } from "./director.js";
import { compile, program, recordHash, validate, type Edit } from "./program.js";
import { visualVersion } from "./render.js";
import { type Clip, revealFrame, snipFrame } from "./script.js";
import { readings, subtitles } from "./speech.js";

export async function audit(r: Replay, name: string, mode?: string) {
  if (mode && mode !== "sample") throw Error("試写は sample、本編は引数なしで指定してください");
  const sample=mode==="sample", root=".studio/"+name;
  const base=root+(sample?"/sample":""), folder=base+"/film", qc=base+"/qc";
  mkdirSync(qc,{recursive:true,mode:0o700});
  const read=(file:string) => readFileSync(file,"utf8");
  const save=(key:string,data:unknown) => writeFileSync(qc+"/"+key+".json",JSON.stringify(data,null,2)+"\n",{mode:0o600});
  const edit:Edit=JSON.parse(read(root+(sample?"/sample.json":"/edit.json")));
  const games=program(name,r,edit);
  const clips:Clip[]=JSON.parse(read(folder+"/timeline.json"));
  const render=JSON.parse(read(folder+"/render.json"));
  assert.equal(render.edit,digest(edit),"台本が変更されています");
  assert.equal(render.record,recordHash(games),"記録の版が違います");
  assert.equal(render.version,visualVersion(games),"描画コードの版が違います");
  assert.equal(render.timeline,digest(clips),"タイムラインが変更されています");
  const engine={...nemo(),synthesize:async():Promise<Buffer>=>{throw Error("音声キャッシュがありません");}};
  assert.equal(digest(await compile(games,engine)),digest(clips),"音声と台本が対応していません");
  assert.equal(read(folder+"/subtitles.srt"),subtitles(clips));
  assert.equal(read(folder+"/readings.tsv"),readings(clips));
  assert.equal(render.frames,clips.at(-1)!.start+clips.at(-1)!.frames);
  if(!sample) {
    for(const game of games) assert.equal(digest(JSON.parse(read(".studio/"+game.name+"/replay/replay.json"))),digest(game.replay));
    const result=validate(games);
    const list=chapters(clips);
    assert(list.length>=3 && list.every(c=>c.stop-c.start>=10*fps),"短すぎる章があります");
    save("coverage",result);
  }
  await loadFonts();
  const director=new Director(games);
  const refs=clips.map(c=>c.cues.map(q=>{
    director.frame(c,q.begin);
    return bandReference(q,director.a.g.getImageData(0,H-bandHeight,W,bandHeight).data);
  }));
  const minCaption=director.a.minCaption;
  const report=inspectMedia(clips.map(c=>({...c,event:c.turn})),render.frames,refs.flat().length,folder);
  const samples=clips.map(c=>{
    const marks=new Set([0,Math.floor(c.frames*.68),c.frames-1,...c.cues.map(q=>Math.floor((q.begin+q.end)/2))]);
    if(c.scene==="cut" || c.example==="hit" || c.example==="miss"){
      for(const n of [snipFrame(c),revealFrame(c)]) for(const i of [-1,0,1,6])marks.add(n+i);
    }
    for(const s of c.sounds)marks.add(s.frame);
    return marks;
  });
  const frames:{index:number;local:number;frame:number;match:number}[]=[];
  const {motion,...band}=await inspectBand(clips,refs,folder+"/movie.mp4",(index,local,pixels)=>{
    if(!samples[index].has(local))return;
    const c=clips[index];
    director.frame(c,local);
    const target=grayBlocks(director.a.g.getImageData(0,0,W,H).data);
    frames.push({index,local,frame:c.start+local,match:+compareBand(pixels,target).toFixed(6)});
  });
  const minFrame=Math.min(...frames.map(row=>row.match));
  assert.equal(frames.length,samples.reduce((n,s)=>n+s.size,0));
  save("frames",{minFrame,frames});
  save("motion",motion);
  save("captions",band);
  const {truePeak,review,events}=report.summary;
  const ok=!(band.problems.length || review.length || events.length || truePeak> -1 || minCaption<56 || minFrame<.975);
  const assets=["movie.mp4","subtitles.srt","render.json","timeline.json","readings.tsv","sounds.json"]
    .map(k=>"film/"+k).concat(["chapters.txt",...(sample?[]:["record.json","edit.json","replay/replay.json"])]);
  const files=Object.fromEntries(assets.map(key=>[key,createHash("sha256").update(readFileSync(base+"/"+key)).digest("hex")]));
  if(!sample && games.length===2) {
    for(const key of ["record.json","replay/replay.json"]) {
      const path=".studio/"+games[0].name+"/"+key;
      files[path]=createHash("sha256").update(readFileSync(path)).digest("hex");
    }
  }
  save("report",{...report,ok,minCaption,files});
  console.log("字幕帯",band,"最小字幕",minCaption,"px","逆戻り候補",motion.candidates.length,"大きな変化",motion.jumps.length);
  console.log("描画照合",frames.length,"フレーム、最低相関",minFrame);
  console.log("音量・同期",report.summary);
  if(!ok)process.exitCode=1;
}
