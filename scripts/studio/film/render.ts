import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { clearAllCache, loadImage } from "@napi-rs/canvas";
import { captureBoards } from "./board.js";
import { writeDesk } from "./review.js";
import { writeGuide } from "./contest/guide.js";
import { contrast } from "./contest/evidence.js";
import { metadata, mp3 } from "./metadata.js";
import { digest } from "../match.js";
import { type Replay } from "../replay.js";
import { Director } from "./director.js";
import { mix } from "./mix.js";
import { loadAssets } from "./paint.js";
import { actors, colorTable, fps, illustrations, type Clip, type Shot } from "./script.js";
import { nemo, readings, srt, timeline } from "./voice.js";

async function encode(d: Director, clip: Clip, file: string) {
  const tmp = file + ".writing.mp4";
  const process = spawn("ffmpeg", ["-hide_banner", "-v","error","-y","-f","rawvideo",
    "-pix_fmt","rgba","-s","1920x1080","-r",String(fps),"-i","pipe:0","-an",
    "-vf","scale=out_color_matrix=bt709,format=yuv420p,setsar=1","-threads","6","-c:v","libx264",
    "-preset","veryfast","-crf","16","-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709",
    "-video_track_timescale","30000",tmp], { stdio: ["pipe", "ignore", "inherit"] });
  const complete = once(process, "close");
  try {
    for (let j = 0; j < clip.frames; j++) {
      const frame = d.frame(clip, j).data();
      if (!process.stdin.write(frame)) await once(process.stdin, "drain");
    }
    process.stdin.end();
    const [code] = await complete;
    if (code !== 0) throw Error("FFmpeg が停止しました " + code);
    renameSync(tmp, file);
  } finally {
    if (process.exitCode === null) process.kill();
  }
}

function videoVersion(edit: Shot[], contest: boolean) {
  const files = ["director.ts","paint.ts","render.ts","script.ts","fonts.ts","charts.ts","props.ts","../stats.ts"].map(k => "scripts/studio/film/" + k)
    .concat(contest ? ["scripts/studio/film/piece.ts"] : actors.map(id => ".studio/art/" + id + ".png"),
      ["items", "shore", "actions", "weather", "voyage"].map(k => "packages/client/public/hellapagos/" + k + ".webp"));
  if (edit.some(c => c.scene === "harbor")) files.push(".studio/art/HARBOR.png");
  if (contest) {
    const dir = "scripts/studio/film/contest/";
    files.push("scripts/studio/decisions.ts", ...readdirSync(dir).filter(f => f.endsWith(".ts")).sort().map(f => dir+f),
      ...["cards","common","options","validation"].map(f => "packages/shared/src/games/hellapagos/"+f+".ts"));
  }
  for (const id of illustrations) if (edit.some(c => c.image === id)) files.push(".studio/art/" + id + ".png");
  return digest(files.map(f => digest(readFileSync(f).toString("base64"))));
}

// 章の時刻や録音の位置が変わっても、同じ絵は再利用する。声の強弱と長さは表情の描画に必要。
export function visualKey(c: Clip) {
  return { ...c, start: 0, music: undefined, effect: undefined, chapter: undefined, reading: undefined,
    audio: undefined, second: c.second?.speaker, hold: undefined, pause: undefined };
}

export async function render(replay: Replay, edit: Shot[], folder: string, mode: "prepare" | "render" | "mix" = "render") {
  for (const c of edit) if (c.scene === "compare" || c.statement) contrast(replay,c);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const save = (name: string, value: string) => writeFileSync(folder + "/" + name, value, { mode: 0o600 });
  const clips = await timeline(replay, edit, nemo());
  const contest = colorTable(replay.ids);
  const last = clips.at(-1)!;
  const frames = last.start + last.frames;
  save("timeline.json", JSON.stringify(clips, null, 2));
  save("subtitles.srt", srt(clips));
  save("readings.tsv", readings(clips));
  writeDesk(replay, clips, resolve(folder, ".."));
  if (contest) writeGuide(replay,clips,resolve(folder,".."));
  metadata(folder, clips, contest);
  console.log(clips.length + "カット・" + frames + "フレーム・" + (frames / fps).toFixed(3) + "秒");
  const wav = resolve(folder, "mix.wav");
  mix(replay, clips, wav);
  mp3(folder);
  if (mode === "prepare") return;
  await loadAssets(contest);
  const boards = await captureBoards(replay, edit, folder);
  const dir = new Director(replay, new Map(await Promise.all([...boards].map(
    async ([event, file]) => [event, await loadImage(file)] as const))));
  const cache = folder + "/segments";
  mkdirSync(cache, { recursive: true });
  const version = videoVersion(edit, contest), segments: string[] = [];
  const logVersion = digest([replay.timeline, dir.stats.totals]);
  const started = Date.now();
  let created = 0;
  for (const [i, c] of clips.entries()) {
    const moment = replay.timeline[c.event];
    const file = digest([version, visualKey(c), c.scene === "board" ? boards.get(c.event) : null,
      ["ledger", "history", "polls", "roundup", "ammunition", "collision", "pledge", "recall"].includes(c.scene) ||
      c.echo || c.statement || c.run || c.received || c.jointRaft || c.scene==="interview" ? logVersion : null,
      moment, replay.ids, replay.positions[moment.position],
      contest && moment.position ? replay.positions[moment.position - 1].state : null,
      dir.expressions[c.event],
      moment.position ? replay.positions[moment.position - 1].state.hands : []]) + ".mp4";
    const path = cache + "/" + file;
    if (!existsSync(path)) {
      if (mode === "mix") throw Error("映像キャッシュがありません " + i);
      await encode(dir, c, path);
      created += c.frames;
    }
    segments.push("file '" + basename(path) + "'\nduration " + (c.frames / fps).toFixed(9));
    console.log(i + 1, c.scene, c.start, c.frames, (1000 * created / (Date.now() - started + 1)).toFixed(1) + "fps");
    if (i % 8 === 7) clearAllCache();
  }
  save("segments/list.txt", segments.join("\n"));
  const temp = folder + "/assembling.mp4";
  execFileSync("ffmpeg", ["-v","error","-y","-f","concat","-safe","1","-i",cache + "/list.txt",
    "-i",wav,"-f","ffmetadata","-i",folder + "/chapters.ffmeta","-map_chapters","2",
    "-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","224k","-ar","48000",
    "-movflags","+faststart","-metadata:s:a:0","language=jpn",temp]);
  const info = JSON.parse(execFileSync("ffprobe", ["-v","error","-show_streams","-of","json",temp], { encoding: "utf8" }));
  const [video, audio] = info.streams;
  if (+video.nb_frames !== frames || video.width !== 1920 || video.height !== 1080 ||
      Math.abs(+video.duration - frames / fps) > .034 || Math.abs(+audio.duration - frames / fps) > .034)
    throw Error("書き出した映像・音声の長さが台本と異なります");
  renameSync(temp, folder + "/movie.mp4");
  console.log("完成", folder + "/movie.mp4", "最小字幕", dir.minCaption);
}
