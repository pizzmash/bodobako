import type { Replay } from "../replay.js";
import { lineBand } from "./contest/skin.js";
import { Director } from "./director.js";
import { loadFonts } from "../../../core/film/fonts.js";
import { H, W } from "./paint.js";
import { captionCues, fps, type Clip } from "./script.js";
import { bandHeight, bandReference, inspectBand } from "../../../core/film/caption-audit.js";
export { compareBand } from "../../../core/film/caption-audit.js";

function expected(d:Director,c:Clip,cue:{begin:number;end:number}){
  d.c=c;
  d.e=d.replay.timeline[c.event];
  d.t=cue.begin/fps;
  lineBand(d);
  return bandReference(cue, d.g.getImageData(0,H-bandHeight,W,bandHeight).data);
}

export async function inspectCaptions(replay:Replay,clips:Clip[],movie:string){
  await loadFonts();
  const d=new Director(replay);
  const refs=clips.map(c=>captionCues(c).map(cue=>expected(d,c,cue)));
  return inspectBand(clips, refs, movie);
}
