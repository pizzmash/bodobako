import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { renameSync } from "node:fs";
import { fps, rate } from "./format.js";

export async function encode(frames: number, file: string, draw: (index: number) => Buffer) {
  const tmp = file + ".writing.mp4";
  const process = spawn("ffmpeg", ["-hide_banner", "-v","error","-y","-f","rawvideo",
    "-pix_fmt","rgba","-s","1920x1080","-r",String(fps),"-i","pipe:0","-an",
    "-vf","scale=out_color_matrix=bt709,format=yuv420p,setsar=1","-threads","6","-c:v","libx264",
    "-preset","veryfast","-crf","16","-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709",
    "-video_track_timescale","30000",tmp], { stdio: ["pipe", "ignore", "inherit"] });
  const complete = once(process, "close");
  try {
    for (let j = 0; j < frames; j++) {
      const frame = draw(j);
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

export function assemble(folder: string, frames: number) {
  const temp = folder + "/assembling.mp4";
  execFileSync("ffmpeg", ["-v","error","-y","-f","concat","-safe","1","-i",folder + "/segments/list.txt",
    "-i",folder + "/mix.wav","-f","ffmetadata","-i",folder + "/chapters.ffmeta","-map_chapters","2",
    "-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","224k","-ar",String(rate),
    "-movflags","+faststart","-metadata:s:a:0","language=jpn",temp]);
  const info = JSON.parse(execFileSync("ffprobe", ["-v","error","-show_streams","-of","json",temp], { encoding: "utf8" }));
  const [video, audio] = info.streams;
  if (+video.nb_frames !== frames || video.width !== 1920 || video.height !== 1080 ||
      Math.abs(+video.duration - frames / fps) > .034 || Math.abs(+audio.duration - frames / fps) > .034)
    throw Error("書き出した映像・音声の長さが台本と異なります");
  renameSync(temp, folder + "/movie.mp4");
}

export function mp3(folder: string) {
  execFileSync("ffmpeg", ["-v","error","-y","-i",folder + "/mix.wav","-c:a","libmp3lame",
    "-b:a","192k",folder + "/mix.mp3"]);
}
