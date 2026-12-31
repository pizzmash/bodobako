import { clearAllCache, createCanvas } from "@napi-rs/canvas";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { digest } from "../../../core/digest.js";
import { writeChapters } from "../../../core/film/chapters.js";
import { assemble, encode, mp3 } from "../../../core/film/encode.js";
import { loadFonts } from "../../../core/film/fonts.js";
import { fps } from "../../../core/film/format.js";
import { mixTracks } from "../../../core/film/mix.js";
import { nemo } from "../../../core/film/voice.js";
import type { Replay } from "../replay.js";
import { Director } from "./director.js";
import { compile, program, recordHash, validate, type Edit, type Program } from "./program.js";
import { hit, revealFrame, type Clip } from "./script.js";
import { readings, subtitles } from "./speech.js";

export function visualVersion(games: Program) {
  const dir="scripts/studio/games/time-bomb/film/";
  const files=[
    ...["cast","piece","encode","format","fonts","paint"].map(f=>"scripts/studio/core/film/"+f+".ts"),
    ...readdirSync(dir).sort().filter(f=>f.endsWith(".ts") && !["thumbnail.ts","audit.ts"].includes(f)).map(f=>dir+f),
    ...["definition","types","logic"].map(f=>"packages/shared/src/games/time-bomb/"+f+".ts"),
  ];
  return digest([recordHash(games),...files.map(f=>digest(readFileSync(f,"base64")))]);
}

export function sheets(d:Director, clips:Clip[], root:string) {
  const sheet=createCanvas(1440,1500), g=sheet.getContext("2d");
  for (const [i,c] of clips.entries()) {
    if(i%15===0){g.fillStyle="#0c0f1b";g.fillRect(0,0,1440,1500);}
    const x=i%3*480, y=Math.floor(i%15/3)*300;
    const cue=c.cues[c.point??0];
    const ref=c.scene==="cut"?revealFrame(c)+15:cue?Math.floor((cue.begin+cue.end)*.5):Math.round(c.frames*.66);
    g.drawImage(d.frame(c,ref),x,y,480,270);
    for(const q of c.cues)d.frame(c,q.begin);
    g.fillStyle="#e5cb98";
    g.font="17px Heavy";
    g.fillText(i+"   "+c.scene+"   #"+c.turn+"  "+(c.start/fps).toFixed(1)+"s",x+12,y+292);
    if(i%15===14 || i===clips.length-1) writeFileSync(root+"/qc/page-"+String(Math.floor(i/15)+1).padStart(2,"0")+".jpg",
      sheet.toBuffer("image/jpeg",93));
  }
  console.log("字幕の最小サイズ",d.a.minCaption,"px");
}

export async function run(r:Replay, name:string, mode="render", file?:string) {
  if (!["preview","prepare","sample","render","mix"].includes(mode)) throw Error("preview | prepare | sample | render | mix");
  if (file && !/^[\w-]+\.json$/.test(file))throw Error("台本のファイル名を確認してください");
  const sample=mode==="sample";
  const root=".studio/"+name, base=root+(sample?"/sample":""), folder=base+"/film";
  const edit:Edit=JSON.parse(readFileSync(root+"/"+(file??(sample?"sample.json":"edit.json")),"utf8"));
  const games=program(name,r,edit);
  if (!sample && (mode==="render" || mode==="mix")) validate(games);
  const save=(leaf:string, data:string)=>writeFileSync(folder+"/"+leaf,data,{mode:0o600});
  for (const path of [folder+"/segments",base+"/qc"]) mkdirSync(path,{recursive:true,mode:0o700});
  const clips=await compile(games,nemo());
  const last=clips.at(-1)!;
  const frames=last.start+last.frames;
  console.log(clips.length+"カット "+frames+"フレーム "+(frames/fps).toFixed(2)+"秒");
  save("timeline.json",JSON.stringify(clips,null,2)+"\n");
  save("subtitles.srt",subtitles(clips));
  save("readings.tsv",readings(clips));
  writeChapters(folder,clips);
  if (mode!=="preview") {
    // 席順を引き直しても同じ声が聞こえる方向は変えない。
    const used=mixTracks(root,games[0].replay.ids,clips,folder+"/mix.wav",{
      hit,level:e=>({ signal:.75,snip:1.23,bell:.53,vote:.85,thud:1.12,wood:.87,card:.97,toast:.8 })[e],
      overlap:s=>s==="ticktock"?2.21:s==="pressure"?2.4:2,
    });
    save("sounds.json",JSON.stringify(used,null,2));
    mp3(folder);
    if(mode==="prepare") return;
  }
  await loadFonts();
  const d=new Director(games);
  if(mode==="preview")return sheets(d,clips,base);
  const version=visualVersion(games);
  const segments:string[]=[];
  let made=0;
  const start=Date.now();
  for (const [i,c] of clips.entries()){
    const key=digest([version,{...c,start:0,chapter:undefined,audio:undefined,music:undefined,reading:undefined,sounds:undefined}]);
    const path=folder+"/segments/"+key+".mp4";
    if(!existsSync(path)){
      if(mode==="mix")throw Error("映像の再描画が必要です "+i);
      await encode(c.frames,path,f=>d.frame(c,f).data());
      made+=c.frames;
    }
    segments.push("file '"+basename(path)+"'\nduration "+(c.frames/fps).toFixed(9));
    console.log(i+1,clips.length,c.scene,Math.round(1000*made/(Date.now()-start+1))+"fps");
    if(i%6===5)clearAllCache();
  }
  save("segments/list.txt",segments.join("\n"));
  assemble(folder,frames);
  save("render.json",JSON.stringify({version,frames,edit:digest(edit),record:recordHash(games),timeline:digest(clips)}));
  console.log("完成 "+folder+"/movie.mp4");
}
