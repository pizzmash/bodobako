import { createCanvas, clearAllCache } from "@napi-rs/canvas";
import { basename } from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { digest } from "../../../core/digest.js";
import { nemo } from "../../../core/film/voice.js";
import { writeChapters } from "../../../core/film/chapters.js";
import { assemble, encode, mp3 } from "../../../core/film/encode.js";
import { fps } from "../../../core/film/format.js";
import { type Replay } from "../replay.js";
import { Director } from "./director.js";
import { artwork } from "./art.js";
import { mix } from "./mix.js";
import { type Clip, type Shot, timeline, readings, subtitles } from "./script.js";

export function visualVersion(folder: string, r: Replay) {
  const files=[
    ...["format","fonts","encode","cast","paint","piece"].map(f=>"scripts/studio/core/film/"+f+".ts"),
    ...["game","film/art","film/die","film/table","film/view","film/lessons","film/turn-lesson","film/spotlight","film/paths","film/evidence","film/director","film/script"].map(f=>"scripts/studio/games/nyamens/"+f+".ts"),
    ...["definition","logic","types"].map(f=>"packages/shared/src/games/nyamens/"+f+".ts"),
    ...["nyamens","assassin","okami","shirokuma","tuning"].map(f=>folder+"/art/"+f+".svg"),
  ];
  return digest([digest(r),...files.map(file=>digest(readFileSync(file,"base64")))]);
}

export function contactSheets(dir: Director, clips: Clip[], root: string) {
  const sheet=createCanvas(1440,5*298),g=sheet.getContext("2d");
  const min: number[]=[];
  for (const [i,c] of clips.entries()) {
    if (i%15===0) { g.fillStyle="#080e1c"; g.fillRect(0,0,sheet.width,sheet.height); }
    const x=i%3*480,y=Math.floor((i%15)/3)*298;
    const frame=c.cues.length?Math.floor((c.cues[0].begin+c.cues[0].end)/2):Math.min(c.frames-1,Math.ceil(c.frames*.7));
    dir.d.minCaption=Infinity;
    const canvas=dir.frame(c,frame);
    g.drawImage(canvas,x,y,480,270);
    for (const q of c.cues.slice(1))dir.frame(c,q.begin);
    if(c.cues.length) min.push(dir.d.minCaption);
    g.fillStyle="#edd6a1";g.font="17px Heavy";g.fillText(i+"   "+c.scene+"   #"+c.turn+"   "+(c.start/fps).toFixed(1)+"s",x+12,y+290);
    if (i%15===14 || i===clips.length-1) {
      writeFileSync(root+"/qc/page-"+String(Math.floor(i/15)+1).padStart(2,"0")+".jpg",sheet.toBuffer("image/jpeg",89));
    }
  }
  console.log("最小字幕 "+Math.min(...min)+"px");
}

export async function render(r: Replay, root: string, mode: string, edit: Shot[]) {
  if (!["prepare","preview","render","mix","sample"].includes(mode)) throw Error("prepare | preview | sample | render | mix");
  const draft=mode==="sample";
  const folder=root+(draft?"/sample/film":"/film");
  const save=(file:string, data:string)=>writeFileSync(folder+"/"+file,data,{mode:0o600});
  for (const dir of [folder+"/segments",root+"/qc"]) mkdirSync(dir,{recursive:true,mode:0o700});
  const clips=await timeline(r,edit,nemo());
  const last=clips.at(-1)!;
  const frames=last.start+last.frames;
  console.log(clips.length+"カット "+frames+"フレーム "+(frames/fps).toFixed(2)+"秒");
  save("timeline.json",JSON.stringify(clips,null,2)+"\n");
  save("subtitles.srt",subtitles(clips));
  save("readings.tsv",readings(clips));
  writeChapters(folder,clips);
  if (mode!=="preview") {
    const used=mix(root,r.ids,clips,folder+"/mix.wav");
    save("sounds.json",JSON.stringify(used,null,2));
    mp3(folder);
    if(mode==="prepare") return;
  }
  const dir=new Director(r,await artwork(root));
  if (mode==="preview")return contactSheets(dir,clips,root);
  const version=visualVersion(root,r);
  const cache=folder+"/segments", segments:string[]=[];
  let created=0;
  const start=Date.now();
  for (const [i,c] of clips.entries()){
    const key=digest([version,{ ...c, audio:undefined, music:undefined, sounds:undefined, reading:undefined, chapter:undefined }]);
    const path=cache+"/"+key+".mp4";
    if (!existsSync(path)) {
      if (mode==="mix") throw Error("要再描画 "+i);
      await encode(c.frames,path,j=>dir.frame(c,j).data());
      created+=c.frames;
    }
    segments.push("file '"+basename(path)+"'\nduration "+(c.frames/fps).toFixed(9));
    console.log(i+1,clips.length,c.scene,Math.round(1000*created/(Date.now()-start+1))+"fps");
    if(i%8===7)clearAllCache();
  }
  save("segments/list.txt",segments.join("\n"));
  assemble(folder,frames);
  save("render.json",JSON.stringify({ version, frames, edit:digest(edit),record:digest(r),timeline:digest(clips) }));
  console.log("完成 "+folder+"/movie.mp4");
}

export async function run(r: Replay, name:string, mode="render", file?: string) {
  if (file && !/^[a-zA-Z0-9_-]+\.json$/.test(file))throw Error("台本名を確認してください");
  const root=".studio/"+name;
  const edit: Shot[]=JSON.parse(readFileSync(root+"/"+(file??(mode==="sample"?"sample.json":"edit.json")),"utf8"));
  await render(r,root,mode,edit);
}
