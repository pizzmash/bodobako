import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { digest } from "../../../core/digest.js";
import { loadFonts } from "../../../core/film/fonts.js";
import { assemble, encode } from "../../../core/film/encode.js";
import { fps } from "../../../core/film/format.js";
import { writeChapters } from "../../../core/film/chapters.js";
import { readMatch } from "../replay.js";
import { capture, code } from "./capture.js";
import { paint } from "./paint.js";
import { draft, framesFor, loadProduction, type Production, type Clip } from "./script.js";
import { timeline, stamp } from "./speech.js";
import { mix } from "./mix.js";
import { Album } from "./ink.js";
import { watch, savePoster } from "./watch.js";
import { readPieces } from "./pieces.js";

export const lengthOf = (clips: Clip[]) => clips.at(-1)!.start + clips.at(-1)!.frames;
// MP4 のミリ秒単位の丸めを連結のたびに足すと長編で数フレームずれる。
// concat の時間単位に合わせ、絶対フレーム位置を変換してから差を取る。
export function segmentSeconds({ start, frames }: Pick<Clip, "start" | "frames">) {
  const us = (frame: number) => Math.round((frame * 1e6) / fps);
  return ((us(start + frames) - us(start)) / 1e6).toFixed(6);
}
const save = (path: string, text: string) => writeFileSync(path, text + "\n", { mode: 0o600 });
const json = (path: string, value: unknown) => save(path, JSON.stringify(value, null, 2));
const filmDir = "scripts/studio/games/quacks/film/";
const sourceVersion = () =>
  digest([
    ...[
      "art",
      "ink",
      "pieces",
      "paint",
      "playfield",
      "scoreboard",
      "catalog",
      "table",
      "summary",
      "script",
      "speech",
      "export",
    ].map((f) => readFileSync(filmDir + f + ".ts", "utf8")),
    readFileSync("scripts/studio/core/film/encode.ts", "utf8"),
  ]);
export function selectClips(clips: Clip[], list: string) {
  const numbers = list.split(",").flatMap((item) => {
    if (!/^[1-9]\d{0,3}(-[1-9]\d{0,3})?$/.test(item)) throw Error("試写範囲は 1-4,10,12-14 の形式です");
    const [start, stop = start] = item.split("-").map(Number);
    if (start > stop || stop > clips.length) throw Error("範囲外のカットです " + item);
    return Array.from({ length: stop - start + 1 }, (_, i) => start + i - 1);
  });
  let start = 0;
  return numbers.map((i) => {
    const c = { ...clips[i], start };
    start += c.frames;
    return c;
  });
}

async function picture(p: Production, clips: Clip[], root: string, folder: string, stills: boolean) {
  const { edit, m } = p;
  await loadFonts();
  const frames = clips.flatMap((c) => framesFor(p, c));
  const lib = await capture(m, frames, root + "/film");
  const album = new Album(lib, await readPieces(lib.sheet));
  const cache = root + "/film/segments";
  const part = folder + "/segments";
  for (const dir of [cache, part, folder + "/stills"]) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const list: string[] = [],
    index = [];
  const version = digest([sourceVersion(), lib.sheet, edit.cast, m.record.entries.at(-1)!.digest]);
  for (const [i, c] of clips.entries()) {
    const id = String(i + 1).padStart(3, "0");
    const d = await album.forClip(p, c);
    const draw = paint(d);
    const canvas = draw(Math.min(c.lead + Math.floor(c.amplitude.length * 0.62), c.frames - 1));
    const still = folder + "/stills/" + id + ".jpg";
    writeFileSync(still, canvas.toBuffer("image/jpeg", 90), { mode: 0o600 });
    const info = {
      id,
      time: stamp(c.start),
      scene: c.scene,
      title: c.title,
      minText: d.minText,
      minCaption: d.minCaption,
      lines: d.lines,
    };
    index.push(info);
    if (info.minText < 26 || info.minCaption < 42)
      console.warn("文字サイズ要確認", info.id, info.minText, info.minCaption);
    if (!stills) {
      const key = digest([version, { ...c, start: 0 }, framesFor(p, c).map((r) => lib.files[code(r)])]).slice(0, 32);
      const file = cache + "/" + key + ".mp4";
      if (!existsSync(file)) await encode(c.frames, file, (j) => draw(j).data());
      list.push(key + ".mp4");
    }
    if ((i + 1) % 10 === 0 || i === clips.length - 1)
      console.log(stills ? "構図" : "映像", id, "/", clips.length, stamp(c.start + c.frames));
  }
  json(folder + "/layout.json", index);
  if (!stills) {
    // 試写でも本編と同一の映像断片を使う。concat の入力は安全なファイル名だけ。
    save(
      part + "/list.txt",
      list.map((file, i) => "file '" + file + "'\nduration " + segmentSeconds(clips[i])).join("\n"),
    );
    if (folder !== root + "/film") {
      const { linkSync } = await import("node:fs");
      for (const file of list) {
        if (!existsSync(part + "/" + file)) linkSync(cache + "/" + file, part + "/" + file);
      }
    }
    assemble(folder, lengthOf(clips));
    if (folder === root + "/film") savePoster(root, album.pieces);
  }
}

export async function film(name: string, mode = "render", range?: string) {
  const m = readMatch(name);
  const root = ".studio/" + name;
  if (mode === "draft") return draft(m, root);
  if (!["prepare", "mix", "stills", "sample", "render"].includes(mode))
    throw Error("draft | prepare | mix | stills | sample | render");
  const p = loadProduction(m, root);
  const sampling = mode === "sample";
  if (sampling && !range) throw Error("試写カット番号を指定してください");
  const all = await timeline(p, root);
  const clips = sampling ? selectClips(all, range!) : all;
  const folder = root + (sampling ? "/sample" : "/film");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeChapters(folder, clips);
  if (sampling) {
    mkdirSync(root + "/film", { recursive: true, mode: 0o700 });
    writeChapters(root + "/film", all);
  }
  json(folder + "/timeline.json", clips);
  console.log("台本", clips.length, "カット", stamp(lengthOf(clips)));
  if (mode === "prepare") return;
  if (mode !== "stills") mix(root, clips, folder + "/mix.wav");
  if (mode === "mix") return;
  await picture(p, clips, root, folder, mode === "stills");
  if (mode !== "stills") {
    if (!sampling) watch(p, clips, root);
    json(folder + "/version.json", {
      timeline: digest(clips),
      edit: digest(p.edit),
      record: m.record.entries.at(-1)!.digest,
    });
    console.log(folder + "/movie.mp4");
  }
}
