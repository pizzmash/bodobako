import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { fps, type Clip } from "./script.js";

const width=240, height=136, frame=width*height;
const duration=.34;
const count=Math.ceil(duration*fps);

// 完成 MP4 の縮小輝度で調べる。濃紺の帯 (#09182b) は BT.709 の全域輝度で約22。
// 境界から 32px 余分に離し、斜線のエッジや H.264 圧縮のにじみは数えない。
export function coveredPixels(data: Uint8Array) {
  const frames=data.length/frame;
  assert(Number.isInteger(frames) && frames>0 && frames<=count);
  let sum=0,squares=0,behind=0;
  for(let i=0;i<frame;i++){
    sum+=data[i];
    squares+=data[i]**2;
  }
  const meanY=sum/frame;
  const std=Math.sqrt(Math.max(0,squares/frame-meanY**2));
  for(let k=0;k<frames;k++){
    const x=-140+2540*(1-(1-k/(fps*duration))**3);
    for(let y=0;y<height;y++){
      const start=Math.max(0,Math.ceil((x+62+32-389*y/height)*width/1920));
      for(let col=start;col<width;col++){
        if(Math.abs(data[k*frame+y*width+col]-meanY)>15)behind++;
      }
    }
  }
  return {frames,meanY:+meanY.toFixed(2),std:+std.toFixed(3),behind,
    ok:Math.abs(meanY-22)<5&&std<1&&behind===0};
}

export function inspectWipes(movie:string,clips:Clip[]){
  return clips.flatMap((c,clip)=>{
    if(!c.transition)return [];
    const frames=Math.min(count,c.frames);
    // 端数の丸めで最初のフレームを飛ばさないよう、半コマ前から読み始める。
    const decoded=execFileSync("ffmpeg",["-v","error","-ss",String(Math.max(0,(c.start-.5)/fps)),
      "-i",movie,"-an","-frames:v",String(frames),"-vf","scale="+width+":"+height+":flags=area,format=gray",
      "-f","rawvideo","-"]);
    assert.equal(decoded.length,frame*frames,"転換の検査に必要なフレームが足りません");
    return [{clip,start:c.start,event:c.event,...coveredPixels(decoded)}];
  });
}
