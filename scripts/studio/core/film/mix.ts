import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { rate, samplesPerFrame as spf } from "./format.js";
import { clamp } from "./paint.js";
import { waveform } from "./voice.js";

interface Track<E extends string> {
  start: number;
  lead: number;
  frames: number;
  voiceFrames: number;
  audio: string;
  text: string;
  speaker: string;
  source?: string;
  music: string;
  sounds: { effect: E; frame: number }[];
}
interface Mixing<E extends string> {
  hit: Record<E, number>;
  level: (effect: E) => number;
  overlap?: (music: string) => number;
}

function decode(root: string, key: string) {
  if (!/^[a-z]+$/.test(key)) throw Error("音源名を確認してください");
  const local = root + "/sound/" + key + ".wav";
  const path = existsSync(local) ? local : ".studio/sound/" + key + ".wav";
  const b = execFileSync("ffmpeg", ["-v","error","-i",path,"-f","f32le","-ar",String(rate),"-ac","2","-"],
    {maxBuffer:96*1024*1024});
  const samples = new Float32Array(b.buffer,b.byteOffset,b.length/4);
  let sum=0, peak=0;
  for (const v of samples) { sum+=v*v; peak=Math.max(peak,Math.abs(v)); }
  if (!sum) throw Error("無音の素材 "+path);
  return { samples, peak, rms:Math.sqrt(sum/samples.length), path };
}

export function mixTracks<E extends string>(
  root: string, ids: string[], clips: Track<E>[], file: string, { hit, level, overlap: seconds }: Mixing<E>,
) {
  const last = clips.at(-1)!;
  const size = (last.start+last.frames)*spf;
  const stereo = new Float32Array(size*2);
  const library = new Map<string,ReturnType<typeof decode>>();
  const sound = (key:string) => {
    if (!library.has(key)) library.set(key,decode(root,key));
    return library.get(key)!;
  };
  const duck = new Float32Array(size).fill(1);
  for(const c of clips) {
    if(!c.audio)continue;
    const start = (c.start+c.lead)*spf, stop=start+c.voiceFrames*spf;
    const before = rate*.19, after=rate*.48;
    for(let i=Math.max(0,start-before);i<Math.min(size,stop+after);i++) {
      const a=clamp(Math.min((i-start+before)/before,(stop+after-i)/after));
      duck[i]=Math.min(duck[i],1-a*(c.source==="privateComment"?.62:.38));
    }
  }
  let from = 0;
  for(const [i,c] of clips.entries()) {
    if (clips[i+1]?.music===c.music) continue;
    const stop=(c.start+c.frames)*spf;
    if (c.music!=="none") {
      const {samples, rms, peak}=sound(c.music);
      const overlap=Math.round(rate*(seconds?.(c.music) ?? 2));
      const loop=samples.length/2-overlap;
      if (loop<=overlap) throw Error("曲が短すぎます");
      const gain=Math.min(.029/rms,.19/peak);
      const fade=Math.floor(Math.min(rate*.65,(stop-from)/3));
      const tail=stop===size || clips[i+1]?.music==="none" ? 0 : Math.floor(fade*.7);
      for(let j=from;j<Math.min(size,stop+tail);j++) {
        const pos=j-from, at=pos%loop;
        const amp=gain*duck[j]*clamp(Math.min(pos/fade,(stop+tail-j)/(stop===size?rate*1.5:fade)));
        const t = pos>=loop && at<overlap ? at/overlap*Math.PI/2 : Math.PI/2;
        for(let k=0;k<2;k++) {
          let v=samples[2*at+k];
          if(t<Math.PI/2)v=v*Math.sin(t)+samples[2*(at+loop)+k]*Math.cos(t);
          stereo[2*j+k]+=amp*v;
        }
      }
    }
    from=stop;
  }
  for(const c of clips) {
    for(const {effect,frame} of c.sounds){
      const { samples, rms, peak }=sound(effect);
      const multi=c.sounds.length>1;
      const gain=Math.min(.24/peak,.050/rms)*(multi?.82:1)*level(effect);
      const start=(c.start+frame)*spf-Math.round(hit[effect]*rate);
      for (let j=Math.max(0,-start);j<samples.length/2 && j+start<size;j++) {
        const a=clamp(Math.min(j/200,(samples.length/2-j)/850))*gain;
        for(let k=0;k<2;k++)stereo[(start+j)*2+k]+=samples[j*2+k]*a;
      }
    }
    if(!c.audio)continue;
    const raw=waveform(readFileSync(c.audio)), origin=(c.start+c.lead)*spf;
    const aside=c.source==="privateComment";
    let sum=0,count=0;
    for(const v of raw)if(Math.abs(v)>230){sum+=v*v;count++;}
    if(!sum)throw Error("発話を確認してください "+c.text);
    const norm=(aside?.121:.133)/Math.sqrt(sum/count);
    const pan=c.source==="publicSpeech" ? (ids.indexOf(c.speaker)-2)*.06 : 0;
    for(let i=0;i<raw.length;i++) {
      const value=.86*Math.tanh(raw[i]*norm/.86)*clamp(Math.min(i/180,(raw.length-i)/460));
      const p=(origin+i)*2;
      stereo[p]+=(1-pan)*value;
      stereo[p+1]+=(1+pan)*value;
      if (aside && p+7333<stereo.length) {
        stereo[p+5184]+=.09*value;
        stereo[p+7333]+=.07*value;
      }
    }
  }
  execFileSync("ffmpeg",["-v","error","-y","-f","f32le","-ar",String(rate),"-ac","2","-i","-",
    "-af","highpass=f=44,acompressor=threshold=0.22:ratio=2.2:attack=12:release=105:makeup=1.18,alimiter=limit=0.82:level=0",
    "-c:a","pcm_s16le",file], {input:Buffer.from(stereo.buffer)});
  return [...library.values()].map(v=>v.path);
}
