import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { H, W } from "./paint.js";
import { fps } from "./format.js";
import { MotionScan } from "./motion.js";

type Cue = { begin: number; end: number };
type Reference = { cue: Cue; pixels: Uint8Array };
type Span = { start: number; frames: number; transition?: unknown };

// 色の境界線を避け、名前・宛先も含めて字幕帯の中身を調べる。
const block=8, height=224, size=(W/block)*(height/block);
const fullSize=(W/block)*(H/block);
const opening=Math.ceil(.34*fps);

export const bandHeight = height;
export function bandReference(cue: Cue, p: Uint8ClampedArray): Reference {
  return {cue,pixels:grayBlocks(p,height)};
}

export function grayBlocks(p: Uint8ClampedArray, rows=H) {
  assert.equal(p.length, W*rows*4);
  const pixels=new Uint8Array(W/block * (rows/block));
  for(let y=0;y<rows;y+=block)for(let x=0;x<W;x+=block){
    let sum=0;
    for(let r=y;r<y+block;r++)for(let j=4*(r*W+x);j<4*(r*W+x+block);j+=4)
      sum+=.2126*p[j]+.7152*p[j+1]+.0722*p[j+2];
    pixels[(y*W/block+x)/block]=Math.round(sum/(block*block));
  }
  return pixels;
}

// 発声中は文字の位置・形を正規化相関で比較する。無声時は一瞬の名札だけでも検出する。
export function compareBand(frame:Uint8Array,reference?:Uint8Array){
  if(!reference)return frame.some(p=>p>76) ? 0 : 1;
  assert.equal(frame.length,reference.length);
  let x=0,y=0,xx=0,yy=0,xy=0;
  for(let i=0;i<frame.length;i++){
    const a=frame[i], b=reference[i];
    x+=a; y+=b; xx+=a*a; yy+=b*b; xy+=a*b;
  }
  const n=frame.length;
  const denominator=Math.sqrt((xx-x*x/n)*(yy-y*y/n));
  return denominator>0?(xy-x*y/n)/denominator:0;
}

export async function inspectBand(clips: Span[], refs: Reference[][], movie: string,
  visit?: (index: number, local: number, pixels: Uint8Array) => void) {
  assert.equal(refs.length,clips.length);
  const scan = new MotionScan(clips);
  const video=spawn("ffmpeg",["-v","error","-xerror","-threads","4","-i",movie,"-an","-vf",
    "scale="+W/block+":"+H/block+":flags=area,format=gray","-vsync","0","-f","rawvideo","pipe:1"],
    {stdio:["ignore","pipe","inherit"]});
  const closed=once(video,"close");
  let carry=Buffer.alloc(0);
  let frame=0,index=0,voiced=0,empty=0,masked=0,min=1;
  const problems:{index:number;start:number;frames:number;expected:"voice"|"blank"}[]=[];
  try{
    for await(const chunk of video.stdout){
      const data:Buffer=carry.length?Buffer.concat([carry,chunk]):chunk;
      let next=0;
      for(;next+fullSize<=data.length;next+=fullSize,frame++){
        const pixels = data.subarray(next,next+fullSize);
        scan.push(pixels);
        if(frame===clips[index].start+clips[index].frames)index++;
        const c=clips[index];
        assert(c,"映像の末尾に余分なフレームがあります");
        const local=frame-c.start;
        visit?.(index,local,pixels);
        const ref=refs[index].find(({cue})=>local>=cue.begin && local<cue.end);
        // ワイプ開始部は inspectWipes で別に全フレームを照合する。
        if(c.transition && local<opening){
          assert(!ref,"切り替えで声の字幕が隠れます "+index);
          masked++;
          continue;
        }
        if(ref)voiced++;else empty++;
        const correlation=compareBand(pixels.subarray(fullSize-size),ref?.pixels);
        if(ref)min=Math.min(correlation,min);
        if(correlation<.975){
          const last=problems.at(-1),wanted=ref?"voice":"blank";
          if(last && last.index===index && last.expected===wanted && last.start+last.frames===frame)last.frames++;
          else problems.push({index,start:frame,frames:1,expected:wanted});
        }
      }
      carry=Buffer.from(data.subarray(next));
    }
    const [status]=await closed;
    assert.equal(status,0,"字幕帯の読み取りに失敗しました");
    assert.equal(carry.length,0);
    assert.equal(frame,clips.at(-1)!.start+clips.at(-1)!.frames);
  }finally{
    if(video.exitCode===null)video.kill();
  }
  return {frames:frame,voiced,empty,masked,minCorrelation:+min.toFixed(5),problems,motion:scan.report()};
}
