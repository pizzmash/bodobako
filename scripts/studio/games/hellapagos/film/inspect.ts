import { rate, samplesPerFrame as spf } from "../../../core/film/format.js";
import { waveform } from "../../../core/film/voice.js";
import { strict as assert } from "node:assert";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Replay } from "../replay.js";
import { chapters } from "../../../core/film/chapters.js";
import { actor, captionCues, fps, sourceText, type Clip } from "./script.js";
import { srt } from "./voice.js";

// Paint.text は上下中央が基準。カードを回したり拡大したりした後の画面座標に戻す。
export function labelBounds(m: Record<"a"|"b"|"c"|"d"|"e"|"f",number>, x: number, y: number, width: number, size: number) {
  const cx=m.a*(x+width/2)+m.c*y+m.e, cy=m.b*(x+width/2)+m.d*y+m.f;
  const dx=(Math.abs(m.a)*width+Math.abs(m.c)*size)/2, dy=(Math.abs(m.b)*width+Math.abs(m.d)*size)/2;
  const px=size*Math.min(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d));
  return {left:cx-dx,right:cx+dx,top:cy-dy,bottom:cy+dy,px};
}

const block = rate / 100; // 10ms
function envelope(input: Int16Array) {
  const out = new Float32Array(Math.ceil(input.length / block));
  for (let i = 0; i < input.length; i += block) {
    let sum = 0;
    for (let j = i; j < i + block && j < input.length; j++) sum += input[j] ** 2;
    out[i / block] = Math.sqrt(sum / block);
  }
  return out;
}

// BGM と効果音を含む書き出し音声の強弱と、収録した声の強弱を照合する。
// 全文を毎回合成せず、声ごとに個別の時間ずれを検出できる。
export function alignment(voice: Int16Array, output: Int16Array, offset: number) {
  const radius = 18;
  const first = Math.max(0, offset - radius * block);
  const a = envelope(voice);
  const b = envelope(output.subarray(first, offset + voice.length + radius * block));
  const center = Math.round((offset - first) / block);
  let best = -Infinity, lagMs = 0;
  for (let lag = -radius; lag <= radius; lag++) {
    let x = 0, y = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < a.length; i++) {
      const v = a[i], w = b[i + center + lag] ?? 0;
      x += v; y += w; xx += v * v; yy += w * w; xy += v * w;
    }
    const n = a.length;
    const score = (n * xy - x * y) / Math.sqrt(Math.max(1, (n * xx - x * x) * (n * yy - y * y)));
    if (score > best) { best = score; lagMs = lag * 10; }
  }
  return { lagMs, correlation: Math.round(best * 1000) / 1000 };
}

export function checkTimeline(replay: Replay, clips: Clip[], subtitles: string) {
  let cursor = 0;
  assert(clips.length > 0, "台本が空です");
  for (const [i, c] of clips.entries()) {
    assert.equal(sourceText(replay, c) ?? "NARRATOR", c.speaker, "話者の不一致 " + i);
    assert.equal(c.together !== undefined, !!c.second, "同時発言の音声数 " + i);
    if (c.second) assert.equal(c.second.speaker, actor(c.partner!), "二人目の不一致 " + i);
    assert(c.frames > 0 && c.start === cursor, "タイムラインに隙間か重なりがあります " + i);
    assert(c.lead + c.voiceFrames <= c.frames && c.voiceFrames === c.amplitude.length, "発話位置の不一致 " + i);
    assert.equal(!!c.text, c.voiceFrames > 0, "字幕と発話の長さが不一致 " + i);
    assert.equal(!!c.text, !!c.audio, "台詞の音声がありません " + i);
    cursor += c.frames;
  }
  assert.equal(subtitles, srt(clips), "SRT と音声の開始・終了位置が一致しません");
  return cursor;
}

interface MediaChapter {
  start_time: string;
  end_time: string;
  tags?: { title?: string };
}

export function checkChapters(clips: Clip[], embedded: MediaChapter[], text: string) {
  const expected = chapters(clips);
  assert.equal(embedded.length, expected.length, "MP4 の章の数");
  for (const [i, { start, stop, title }] of expected.entries()) {
    const actual = embedded[i];
    assert.equal(actual.tags?.title, title, "MP4 の章名 " + i);
    // MP4 の時刻単位はミリ秒。フレーム単位からの変換分だけ許容する。
    assert(Math.abs(Number(actual.start_time) - start / fps) < .001 &&
      Math.abs(Number(actual.end_time) - stop / fps) < .001, "MP4 の章の時刻 " + i);
  }
  assert.equal(text.trimEnd(), expected.map(c => c.time + " " + c.title).join("\n"), "投稿用の章一覧");
  return expected.length;
}

export function inspect(replay: Replay, clips: Clip[], folder: string) {
  const movie = folder + "/movie.mp4";
  const frames = checkTimeline(replay, clips, readFileSync(folder + "/subtitles.srt", "utf8"));
  const duration = frames / fps;
  const { streams, chapters: embedded } = JSON.parse(execFileSync("ffprobe", ["-v","error","-of","json","-show_chapters","-show_entries",
    "stream=codec_name,color_primaries,pix_fmt,duration,width,height,channels,r_frame_rate,avg_frame_rate,sample_rate,start_time,nb_frames",
    movie], { encoding: "utf8" }));
  const chapterCount = checkChapters(clips, embedded, readFileSync(folder + "/../chapters.txt", "utf8"));
  const [v, a] = streams;
  assert(v.width === 1920 && v.height === 1080 && v.codec_name === "h264" && v.pix_fmt === "yuv420p" &&
    v.color_primaries === "bt709" && v.r_frame_rate === fps + "/1", "映像形式");
  assert(a.codec_name === "aac" && a.channels === 2 && +a.sample_rate === rate, "音声形式");
  assert(+v.nb_frames === frames && +v.start_time === 0 && +a.start_time === 0 &&
    Math.abs(+v.duration - duration) < .034 && Math.abs(+a.duration - duration) < .034, "映像と音声の長さ");
  const timestamps = execFileSync("ffprobe", ["-v","error","-select_streams","v:0","-show_entries","packet=pts_time",
    "-of","csv=p=0",movie], { encoding: "utf8", maxBuffer: 20_000_000 }).trim().split(/\r?\n/).map(Number).sort((a,b) => a-b);
  assert(timestamps.length === frames && timestamps.every((ts, i) => Math.abs(ts - i / fps) < .001),
    "フレーム時刻に重複か欠落があります");
  const check = spawnSync("ffmpeg", ["-hide_banner","-nostats","-xerror","-threads","6","-i",movie,
    "-vf","blackdetect=d=0.24:pix_th=0.1,freezedetect=n=-72dB:d=1.5", "-af",
    "ebur128=peak=true:framelog=verbose,silencedetect=noise=-44dB:d=1","-f","null","-"], { encoding: "utf8", maxBuffer: 16_000_000 });
  assert.equal(check.status, 0, check.stderr.slice(-450));
  const events = check.stderr.split("\n").filter(l => /black_start:|freeze_(start|end|duration):|silence_(start|end):/.test(l));
  const loudness = Number(check.stderr.match(/I:\s*(-?[\d.]+) LUFS/)?.[1]);
  const truePeak = Number(check.stderr.match(/Peak:\s*(-?[\d.]+) dBFS/)?.[1]);
  const range = Number(check.stderr.match(/LRA:\s*([\d.]+) LU/)?.[1]);
  assert([loudness, truePeak, range].every(Number.isFinite), "音量解析に失敗しました");
  const decoded = execFileSync("ffmpeg", ["-v","error","-i",movie,"-vn","-ac","1","-ar",String(rate),"-f","s16le","-"],
    { maxBuffer: Math.ceil((duration + 2) * rate * 2) });
  const pcm = new Int16Array(decoded.buffer, decoded.byteOffset, decoded.length / 2);
  const lines = clips.flatMap((c, index) => {
    if (!c.audio) return [];
    const start = (c.start + c.lead) * spf;
    const voices = (c.second ? [c, c.second] : [c]).map(v => ({ ...v, samples: waveform(readFileSync(v.audio)) }));
    assert.equal(Math.ceil(Math.max(...voices.map(v => v.samples.length)) / spf), c.voiceFrames);
    return voices.map(({ speaker, samples }, k) => {
      // 同時に話した二人については左右の強い側をそれぞれ復号して調べる。
      const offset = c.second ? Math.min(12 * spf, start) : start;
      const data = c.second ? execFileSync("ffmpeg", ["-v","error","-ss",String((start - offset) / rate),
        "-t",String(c.voiceFrames / fps + 1),"-i",movie,"-vn","-af","pan=mono|c0=c" + k,"-f","s16le","-"],
        { maxBuffer: 8_000_000 }) : null;
      const decoded = data ? new Int16Array(data.buffer, data.byteOffset, data.length / 2) : pcm;
      return { index, event: k ? c.together! : c.event, speaker, start: start / rate, ...alignment(samples, decoded, offset) };
    });
  });
  const review = lines.filter(l => Math.abs(l.lagMs) > 30 || l.correlation < .66);
  const summary = {
    shots: clips.length, frames, duration, chapters: chapterCount, loudness, truePeak, range, events,
    voices: Object.fromEntries([...new Set(lines.map(l => l.speaker))].map(id => [id, lines.filter(l => l.speaker === id).length])),
    subtitles: clips.flatMap(captionCues).length, minCorrelation: Math.min(...lines.map(l => l.correlation)),
    maxLagMs: Math.max(...lines.map(l => Math.abs(l.lagMs))), review,
  };
  return { summary, streams, lines };
}
