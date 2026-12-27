import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { fps, type Clip } from "./script.js";

const width=240, height=136, frame=width*height;
const duration=.34;
const count=Math.ceil(duration*fps);

// 切り替えの指定がない場所も含めて、短く別の絵が挟まる A→B→A を探す。
// 手や口の動きと圧縮ノイズを除くため、明るさの差と面積の両方を使う。
function difference(a: Uint8Array, b: Uint8Array) {
  assert.equal(a.length, b.length);
  let sum = 0, changed = 0;
  for (let i = 0; i < a.length; i++) {
    const distance = Math.abs(a[i] - b[i]);
    sum += distance;
    if (distance >= 18) changed++;
  }
  return { mean: sum / a.length, area: changed / a.length };
}

function substantial(change: ReturnType<typeof difference>) {
  return change.mean >= 3.5 && change.area >= .052;
}

// 呼び出し元は渡した配列を上書きしない。保持するのはワイプ１回分と直前のコマのみ。
export class MotionScan {
  private history: { pixels: Uint8Array; change: ReturnType<typeof difference> }[] = [];
  private candidates: { frame: number; length: number }[] = [];
  private jumps: number[] = [];
  private frames = 0;
  private starts: Set<number>;

  constructor(clips: Pick<Clip, "start">[]) {
    this.starts = new Set(clips.map(c => c.start));
  }

  push(pixels: Uint8Array) {
    const previous = this.history.at(-1);
    const change = previous ? difference(previous.pixels, pixels) : { mean: 0, area: 0 };
    if (change.mean > 38 && change.area > .4 && !this.starts.has(this.frames)) this.jumps.push(this.frames);
    if (substantial(change)) {
      for (let length = 1; length < this.history.length; length++) {
        const first = this.history.at(-length)!.change;
        if (!substantial(first)) continue;
        const net = difference(this.history.at(-length - 1)!.pixels, pixels);
        if (net.mean < .46 * Math.min(first.mean, change.mean) && net.area < .5 * Math.min(first.area, change.area)) {
          this.candidates.push({ frame: this.frames - length, length });
        }
      }
    }
    this.frames++;
    this.history.push({ pixels, change });
    if (this.history.length > count + 1) this.history.shift();
  }

  report() {
    return { frames: this.frames, boundaries: this.starts.size - 1, candidates: this.candidates, jumps: this.jumps };
  }
}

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
