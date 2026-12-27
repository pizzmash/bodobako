import { rate, samplesPerFrame as spf } from "../../../core/film/format.js";
import { waveform } from "../../../core/film/voice.js";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Replay } from "../replay.js";
import { clamp } from "./paint.js";
import { drawing } from "./props.js";
import { ballDelay, choiceDelay, colorTable, crystalDelay, fallTime, fps, lastVoter, muzzleTime, revealAfter, votesPerSecond, type Clip, type Shot } from "./script.js";

function source(name: string) {
  const b = execFileSync("ffmpeg", ["-v","error","-i",".studio/sound/" + name + ".wav",
    "-f","f32le","-ar",String(rate),"-ac","2","-"], { maxBuffer: 96 * 1024 * 1024 });
  const data = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
  let sum = 0, peak = 0;
  for (const v of data) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  if (!sum) throw Error("無音の素材 " + name);
  return { data, rms: Math.sqrt(sum / data.length), peak };
}

// 素材の先頭の静けさを差し引き、札が開く瞬間と玉が着地する瞬間に音を合わせる。
// 秒数はカットの先頭基準。負のときは素材側の冒頭を切り詰める。
export function effectTimes(replay: Replay, c: Shot) {
  if (!c.effect || c.effect === "none") return [];
  if (c.effect === "card" && c.flipAt !== undefined) return [c.flipAt - .267];
  if (c.effect === "report") {
    const move = replay.timeline[c.event]?.move;
    if (c.scene !== "shoot" || move?.type !== "use" || move.mode !== "shoot")
      throw Error("発砲が確定した局面にのみ発射音を付けられます");
    return [muzzleTime - .225];
  }
  if (c.scene === "vote" && c.effect === "vote" && c.label === "一斉開票") {
    const board = replay.positions[replay.timeline[c.event].position].state.board;
    const votes = Object.keys(board.ballot?.revealed ?? {});
    if (!votes.length) throw Error("開票前のイベントです " + c.event);
    if (colorTable(replay.ids) && lastVoter(replay,c.event) !== undefined) return [crystalDelay - .15];
    return votes.map((_, i) => Math.ceil(((c.openAt??0) + i / votesPerSecond) * fps) / fps - .15);
  }
  if (c.scene === "roll" && (c.effect === "wood" || c.effect === "splash")) {
    const onset = c.effect === "wood" ? .038 : .061;
    const delay = colorTable(replay.ids) ? choiceDelay(c) : 0;
    return drawing(replay, c.event).balls.map((_, i) => delay + fallTime + i * ballDelay - onset);
  }
  if (c.scene === "action" && colorTable(replay.ids))
    return [choiceDelay(c) + revealAfter(0) - (c.effect === "card" ? .267 : .061)];
  return [0];
}

// 元の発砲音は主な打音が約18msで終わる。短い反射音と既存の低い打音を
// 火花の位置に合わせて重ね、札めくりと区別する。２発に聞こえる長い反復は避ける。
function reportTail(master: Float32Array, muzzle: number, crack: ReturnType<typeof source>, body: ReturnType<typeof source>) {
  const layer=(src:typeof crack, at:number, offset:number, ratio:number, gain:number, pan=0)=>{
    const first=muzzle+Math.round(rate*offset);
    const start=rate*at;
    for(let i=0;i<.36*rate && first+i<master.length/2;i++){
      const pos=start+i*ratio,j=Math.floor(pos),fraction=pos-j;
      if(2*j+3>=src.data.length)break;
      const amp=gain/src.peak*clamp((.35-i/rate)/.16);
      for(let k=0;k<2;k++){
        const v=src.data[2*j+k]*(1-fraction)+src.data[2*j+k+2]*fraction;
        master[2*(first+i)+k]+=v*amp*(1+(k?pan:-pan));
      }
    }
  };
  layer(body,.262,.006,1.28,.27);
  layer(crack,.224,.002,.63,.27);
  layer(crack,.224,.011,.43,.18);
  for(let i=0;i<13;i++){
    const t=.026+i*.0098+.0017*Math.sin(i*3);
    layer(crack,.224,t,.38+.095*Math.cos(i*7),.119*Math.exp(-i/5.9),.36*Math.sin(i*5));
  }
}

// 片耳でも台詞が消えない程度に声の位置を席に寄せる。モノラルで左右の和は変わらない。
export function voiceBalance(ids:string[],c:Pick<Clip,"speaker"|"to">) {
  const seat=ids.indexOf(c.speaker);
  const pos=c.to&&seat>=0&&ids.length>1?2*seat/(ids.length-1)-1:0;
  return [1-pos*.135,1+pos*.135] as const;
}

// 心の声の直前だけ、伴奏を静かにして船のベルの余韻を低く響かせる。
// 口にした言葉とひとりごとが続く場面を、耳でも区別できるようにする。
function thoughtCue(track:Float32Array,c:Clip,bell:ReturnType<typeof source>){
  const start=c.start*spf, duration=c.frames*spf;
  for(let i=0;i<duration;i++){
    const soft=clamp(Math.min(i/(rate*.07),(duration-i)/(rate*.18)));
    const at=(start+i)*2;
    const sample=Math.floor(i*.65);
    const gain=i<rate*.7 ? .145/bell.peak*clamp((.7-i/rate)/.54)*clamp(i/180) : 0;
    for(let k=0;k<2;k++){
      track[at+k]*=1-.50*soft;
      if(gain)track[at+k]+=gain*(bell.data[sample*2+k]??0);
    }
  }
}

export function mix(replay: Replay, clips: Clip[], output: string) {
  const end = clips.at(-1)!;
  const n = (end.start + end.frames) * spf;
  const master = new Float32Array(n * 2);
  const sounds = new Map<string, ReturnType<typeof source>>();
  const sound = (key: string) => {
    if (!sounds.has(key)) sounds.set(key, source(key));
    return sounds.get(key)!;
  };

  // 同じ曲のシーンは途切れずに再生。曲の頭と末尾は等電力で重ねる。
  let trackStart = 0;
  for (let i = 0; i < clips.length; i++) {
    const { music, start, frames } = clips[i];
    if (clips[i+1]?.music === music) continue;
    const stop = (start + frames) * spf;
    if (music !== "none") {
      const { data, rms, peak } = sound(music);
      const overlap = rate * 2, duration = data.length / 2 - overlap;
      const gain = music === "surf" ? Math.min(.008 / rms, .09 / peak) : Math.min(.0195 / rms, .16 / peak);
      const fade = Math.min(rate * .86, (stop - trackStart) / 3);
      const tail = stop === n ? 0 : Math.floor(fade * .58);
      for (let j = trackStart; j < Math.min(n, stop + tail); j++) {
        const pos = j - trackStart, k = pos % duration;
        const inOut = Math.min(1, pos / fade, (stop + tail - j) / (stop === n ? 2 * rate : fade));
        const t = pos >= duration && k < overlap ? k / overlap * Math.PI / 2 : Math.PI / 2;
        for (let channel = 0; channel < 2; channel++) {
          const sample = data[k * 2 + channel] * Math.sin(t) + (t < Math.PI / 2 ?
            data[(k + duration) * 2 + channel] * Math.cos(t) : 0);
          master[j * 2 + channel] += gain * inOut * sample;
        }
      }
    }
    trackStart = stop;
  }

  for (const c of clips) {
    if (c.source==="privateComment" && !c.effect && colorTable(replay.ids))
      thoughtCue(master,c,sound("bell"));
    if (c.effect && c.effect !== "none") {
      const { data, peak, rms } = sound(c.effect);
      const gain = Math.min(.24 / peak, .045 / rms) * (c.effect === "wind" ? .36 : c.effect === "surf" ? .32 : 1);
      if(c.effect==="report")
        reportTail(master,c.start*spf+Math.round(rate*muzzleTime),sound("report"),sound("thud"));
      const times = effectTimes(replay, c);
      for (const time of times) {
        const offset = 2 * Math.round(rate * time);
        const start = c.start * spf * 2 + offset;
        const trim = Math.max(0, -offset);
        const scale = c.effect==="report"?gain*1.62:times.length===1?gain:gain*.79;
        for (let i = trim; i < data.length && start + i < master.length; i++)
          master[start + i] += data[i] * scale * clamp((data.length - i) / 2400) * clamp((i - trim) / 240);
      }
    }
    const [left,right]=voiceBalance(replay.ids,c);
    if (c.audio) speak(c, c.audio, c.second ? .94 : left, c.second ? .34 : right);
    if (c.second) speak(c, c.second.audio, .34, .94);
  }

  function speak(c: Clip, path: string, left: number, right: number) {
    const samples = waveform(readFileSync(path));
    const pos = (c.start + c.lead) * spf;
    const aside = c.source === "privateComment";
    let sum = 0, count = 0;
    for (const v of samples) if (Math.abs(v) > 230) { sum += v * v; count++; }
    if (!count) throw Error("音声が小さすぎます " + path);
    const gain = (aside ? .119 : .132) / Math.sqrt(sum / count);
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i] * gain;
      const value = .86 * Math.tanh(v / .86) * Math.min(1, i / 190, (samples.length - i) / 480);
      const j = (pos + i) * 2;
      master[j] += left * value;
      master[j + 1] += right * value;
      if (aside && j + 7333 < master.length) {
        master[j + 5184] += value * .10;
        master[j + 7333] += value * .08;
      }
    }
  }
  execFileSync("ffmpeg", ["-hide_banner","-loglevel","error","-y","-f","f32le","-ar",String(rate),
    "-ac","2","-i","-","-af","highpass=f=44,acompressor=threshold=0.22:ratio=2.2:attack=12:release=105:makeup=1.18,alimiter=limit=0.84:level=0",
    "-c:a","pcm_s16le",output], { input: Buffer.from(master.buffer) });
}
