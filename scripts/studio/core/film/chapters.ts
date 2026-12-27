import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fps } from "./format.js";

interface ChapterClip {
  start: number;
  frames: number;
  chapter?: string;
}

export function chapters(clips: ChapterClip[]) {
  const last = clips.at(-1)!;
  const entries = clips.flatMap(c => c.chapter || !c.start ? [{ start: c.start, title: c.chapter ?? "オープニング" }] : []);
  return entries.map(({ start, title }, i) => {
    if (/[\r\n]/.test(title)) throw Error("章名に改行を含められません");
    const stop = entries[i+1]?.start ?? last.start + last.frames;
    const seconds = Math.floor(start / fps);
    const time = (seconds >= 3600 ? String(Math.floor(seconds / 3600)) + ":" : "") +
      String(Math.floor(seconds / 60) % 60).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
    return { start, stop, time, title };
  });
}

export function writeChapters(folder: string, clips: ChapterClip[]) {
  const root = resolve(folder, "..");
  const index = chapters(clips);
  const save = (file: string, body: string) => writeFileSync(file, body + "\n", { mode: 0o600 });
  save(root + "/chapters.txt", index.map(c => c.time + " " + c.title).join("\n"));
  const content = index.map(c => ["[CHAPTER]", "TIMEBASE=1/" + fps, "START=" + c.start,
    "END=" + c.stop, "title=" + c.title.replace(/[\\=;#]/g, "\\$&")].join("\n"));
  save(folder + "/chapters.ffmeta", [";FFMETADATA1", ...content].join("\n"));
}
