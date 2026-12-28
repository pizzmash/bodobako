import { strict as assert } from "node:assert";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createHash } from "node:crypto";
import { createReadStream, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { chapters } from "../../../core/film/chapters.js";
import { compareBand } from "../../../core/film/caption-audit.js";
import { fps, rate, samplesPerFrame as spf } from "../../../core/film/format.js";
import { MotionScan } from "../../../core/film/motion.js";
import { waveform } from "../../../core/film/voice.js";
import { digest } from "../../../core/digest.js";
import { q } from "../game.js";
import { readMatch } from "../replay.js";
import { loadProduction, type Clip, type Production } from "./script.js";
import { stamp } from "./speech.js";
import { lengthOf } from "./export.js";

const W = 240,
  H = 135,
  band = 111 * W,
  stop = 228,
  size = W * H;
async function fingerprints(root: string) {
  const files: Record<string, string> = {};
  for (const key of [
    "record.json",
    "edit.json",
    "film/timeline.json",
    "film/movie.mp4",
    "watch.html",
    "movie.srt",
    "thumbnail.jpg",
    "chapters.txt",
    "credits.txt",
  ]) {
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(root + "/" + key)) hash.update(chunk);
    files[key] = hash.digest("hex");
  }
  return files;
}
function captions(frame: Uint8Array) {
  const out = new Uint8Array(stop * 24);
  for (let y = 0; y < 24; y++) out.set(frame.subarray(band + y * W, band + y * W + stop), y * stop);
  return out;
}
async function inspectVideo(clips: Clip[], dir: string) {
  const canvas = createCanvas(W, H),
    g = canvas.getContext("2d");
  const refs = [];
  // 同じカットの基準静止画とデコード結果を照合。波形だけを除き、話者の名札は検査する。
  for (const [i, c] of clips.entries()) {
    const img = await loadImage(dir + "/stills/" + String(i + 1).padStart(3, "0") + ".jpg");
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, W, H);
    const data = g.getImageData(0, 0, W, H).data;
    const ref = Uint8Array.from({ length: size }, (_, j) =>
      Math.round(data[j * 4] * 0.2126 + data[j * 4 + 1] * 0.7152 + data[j * 4 + 2] * 0.0722),
    );
    refs.push({
      frame: c.start + c.lead + Math.floor(c.amplitude.length * 0.62),
      body: ref.subarray(0, 108 * W),
      sub: captions(ref),
    });
  }
  const scan = new MotionScan(clips);
  const child = spawn(
    "ffmpeg",
    [
      "-v",
      "error",
      "-xerror",
      "-threads",
      "4",
      "-i",
      dir + "/movie.mp4",
      "-an",
      "-vf",
      `scale=${W}:${H}:flags=area,format=gray`,
      "-vsync",
      "0",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const closed = once(child, "close");
  let carry = Buffer.alloc(0),
    frame = 0,
    index = 0,
    spoken = 0,
    body = 1,
    sub = 1,
    stills = 0;
  const problems: { shot: number; frame: number; type: string; quality: number }[] = [];
  try {
    for await (const chunk of child.stdout) {
      const raw: Buffer = carry.length ? Buffer.concat([carry, chunk]) : chunk;
      let pos = 0;
      for (; pos + size <= raw.length; pos += size, frame++) {
        if (frame === clips[index].start + clips[index].frames) index++;
        const c = clips[index];
        assert(c, "末尾に余分な映像があります");
        const pixels = raw.subarray(pos, pos + size);
        scan.push(pixels);
        const j = frame - c.start - c.lead;
        const expected = j >= 0 && j < c.amplitude.length;
        if (expected) spoken++;
        const quality = compareBand(captions(pixels), expected ? refs[index].sub : undefined);
        if (quality < 0.94 && problems.at(-1)?.shot !== index + 1)
          problems.push({ shot: index + 1, frame, type: expected ? "字幕" : "無字幕", quality });
        sub = Math.min(sub, quality);
        if (frame === refs[index].frame) {
          const match = compareBand(pixels.subarray(0, 108 * W), refs[index].body);
          if (match < 0.965) problems.push({ shot: index + 1, frame, type: "構図", quality: match });
          body = Math.min(body, match);
          stills++;
        }
      }
      carry = Buffer.from(raw.subarray(pos));
    }
    assert.equal((await closed)[0], 0);
    assert.equal(carry.length, 0);
    assert.equal(stills, clips.length);
    assert.equal(frame, lengthOf(clips));
  } finally {
    if (child.exitCode === null) child.kill();
  }
  return { frame, spoken, stills, sub, body, problems, motion: scan.report() };
}
function inspectAudio(clips: Clip[], path: string) {
  const raw = execFileSync(
    "ffmpeg",
    ["-v", "error", "-xerror", "-i", path, "-map", "0:a:0", "-ac", "1", "-ar", String(rate), "-f", "s16le", "-"],
    { maxBuffer: lengthOf(clips) * spf * 2 + rate * 4 },
  );
  const decoded = new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2);
  assert(Math.abs(decoded.length - lengthOf(clips) * spf) < spf, "音声が映像とずれています");
  const measures = clips.map((c, j) => {
    const samples = waveform(readFileSync(c.audio));
    assert.equal(Math.ceil(samples.length / spf), c.amplitude.length);
    const k = (c.start + c.lead) * spf;
    let x = 0,
      y = 0,
      xy = 0;
    for (let t = 0; t < samples.length; t++) {
      const a = samples[t],
        b = decoded[t + k];
      x += a * a;
      y += b * b;
      xy += a * b;
    }
    return {
      shot: j + 1,
      time: stamp(c.start),
      corr: +(xy / Math.sqrt(x * y)).toFixed(4),
      rms: +(10 * Math.log10(y / samples.length / 32768 ** 2)).toFixed(1),
    };
  });
  const meter = spawnMeter(path);
  return {
    measures,
    minCorr: Math.min(...measures.map((v) => v.corr)),
    problems: measures.filter((v) => !(v.corr > 0.72) || v.rms < -28 || v.rms > -10),
    ...meter,
  };
}
function spawnMeter(path: string) {
  const result = spawnSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-nostats",
      "-i",
      path,
      "-map",
      "0:a:0",
      "-af",
      "ebur128=peak=true:framelog=verbose",
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0);
  const run = result.stderr;
  const report = run.slice(run.lastIndexOf("Summary:"));
  const loudness = Number(report.match(/I:\s+(-?[\d.]+) LUFS/)?.[1]);
  const peak = Number(report.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1]);
  if (!Number.isFinite(peak + loudness)) throw Error("音量を計測できません");
  return { loudness, peak };
}

export function inspectStory(p: Production, clips: Clip[]) {
  const { m, stats } = p;
  const warnings: string[] = [];
  const count = (scene: Clip["scene"]) => clips.filter((c) => c.scene === scene).length;
  // 初見向けの導入は判断の前に置く。試写の抜粋や試合中の解説で代用しない。
  const intro = clips
    .slice(
      0,
      clips.findIndex((c) => c.round > 0),
    )
    .filter((c) => c.scene === "lesson" && c.round === 0 && c.quote === undefined);
  const flow = intro.some((c) => c.figures?.map((f) => f.art).join(" ") === "bag star basket");
  if (!intro.some((c) => c.text.includes("勝利点") && c.text.includes("優勝"))) warnings.push("冒頭の勝利条件");
  if (!flow) warnings.push("冒頭の1回の流れ");
  if (!intro.some((c) => c.text.includes("白")) || !intro.some((c) => c.text.includes("バースト")))
    warnings.push("冒頭の白とバースト");
  if (
    !clips.some(
      (c) => c.round === 1 && (c.view === "spot" || c.lens === "award") && c.mark === "judge" && c.show === "points",
    )
  )
    warnings.push("判定マスの勝利点");
  if (
    !clips.some(
      (c) =>
        c.round === 1 &&
        (c.view === "spot" || c.lens === "award") &&
        c.mark === "judge" &&
        (!c.show || c.show === "judge"),
    )
  )
    warnings.push("判定マスの予算");
  const firstRound = clips.filter((c) => c.round === 1);
  if (!firstRound.some((c) => c.lens === "pour")) warnings.push("初回の鍋と着地");
  if (!firstRound.some((c) => c.view === "rewards")) warnings.push("報酬の旗");
  const menu = firstRound.findIndex((c) => c.view === "market" && !c.offer);
  const order = firstRound.findIndex((c) => c.view === "order");
  if (menu < 0 || order <= menu) warnings.push("初回の値段表と注文");
  const effects = new Set(firstRound.slice(0, order).flatMap((c) => (c.view === "market" && c.offer ? [c.offer] : [])));
  for (const key of q.market) if (q.unlock(key) === 1 && !effects.has(key)) warnings.push("初回の値段と効果 " + key);
  if (
    !clips.some(
      (c, i) =>
        c.view === "tails" &&
        clips.slice(i + 1).some((next) => next.round === c.round && next.seat === c.seat && next.lens === "start"),
    )
  )
    warnings.push("しっぽを数えた人の鍋");
  for (const { round, card, players } of stats) {
    if (!clips.some((c) => c.round === round && ["table", "duet", "spiral", "pot", "spot"].includes(c.view ?? "")))
      warnings.push(`第${round}回の鍋`);
    for (const scene of ["ledger", "bags", "fortune"]) {
      if (!clips.some((c) => c.round === round && c.scene === scene)) warnings.push(`第${round}回 ${scene}`);
    }
    for (const [i, player] of players.entries()) {
      if (round === 9) {
        const seat = m.state.board.history[8].seats[i];
        const award = q.result(seat);
        assert.equal(player.d, player.rights === "E" ? 0 : award.vp);
        assert.equal(player.e, player.rights === "D" ? 0 : Math.floor(award.coins / 5));
        const log = m.state.board.events.filter(([r, , s]) => r === 9 && s === i);
        assert.equal(seat.rubies < 2, true);
        if (player.f) assert(log.some((e) => e[3].includes("最終換算") && e[3].includes(String(player.f * 2))));
        assert.equal(seat.startScore + player.bonus + player.d + player.e + player.f, player.score);
      }
    }
    assert.equal(card, m.state.board.history[round - 1].card);
  }
  for (const color of q.market)
    if (!clips.some((c) => c.scene === "book" && c.key === color)) warnings.push("材料 " + color);
  for (const step of "ABCDEF")
    if (!clips.some((c) => c.round === 1 && c.step === step)) warnings.push("初回の " + step);
  for (const scene of ["title", "cast", "bag", "board", "total", "result", "credits"] as const)
    if (!count(scene)) warnings.push(scene);
  const comments = m.table.ids.map((id, i) => {
    const n = clips.filter(
      (c) => c.seat === i && c.quote !== undefined && m.record.entries[c.quote].stage === "play",
    ).length;
    if (!n) warnings.push("判断時の一言 " + id);
    return n;
  });
  const last = stats.at(-1)!;
  const result = last.players.map((v) => ({
    name: m.record.cast[v.id].name,
    score: v.score,
    rank: v.rank,
    tail: v.tail,
  }));
  if (!clips.some((c) => c.round === 9 && c.sequence?.length)) warnings.push("同時公開の推移");
  return { comments, result, warnings };
}
export async function audit(name: string, sample = false) {
  const root = ".studio/" + name;
  const dir = root + (sample ? "/sample" : "/film"),
    movie = dir + "/movie.mp4";
  const p = loadProduction(readMatch(name), root);
  const file = (s: string) => JSON.parse(readFileSync(dir + "/" + s + ".json", "utf8"));
  const clips: Clip[] = file("timeline");
  assert.deepEqual(
    file("version"),
    { timeline: digest(clips), edit: digest(p.edit), record: p.m.record.entries.at(-1)!.digest },
    "台本と映像の版が違います",
  );
  let next = 0;
  const captions = sample ? "" : readFileSync(root + "/movie.srt", "utf8");
  for (const [i, c] of clips.entries()) {
    assert.equal(next, c.start);
    assert(c.lead >= 4 && c.frames - c.lead - c.amplitude.length >= 10);
    next += c.frames;
    if (!sample) {
      const start = stamp(c.start + c.lead),
        stop = stamp(c.start + c.lead + c.amplitude.length);
      assert(captions.includes(start + " --> " + stop));
      assert.equal(c.text, p.edit.shots[i].text);
      assert.equal(c.at, p.edit.shots[i].at);
    }
  }
  const info = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_chapters", "-of", "json", movie], {
      encoding: "utf8",
    }),
  );
  const [v, a] = info.streams;
  assert.equal(v.width, 1920);
  assert.equal(v.height, 1080);
  assert.equal(v.nb_frames, String(next));
  assert.equal(v.r_frame_rate, "30/1");
  // H.264 は符号化順と表示順が異なる。表示時刻順で1フレームずつ進むことを検査する。
  const { packets } = JSON.parse(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts", "-of", "json", movie],
      { encoding: "utf8", maxBuffer: 1_048_576 + next * 80 },
    ),
  ) as { packets: { pts: number }[] };
  assert.equal(packets.length, next);
  const [num, den] = v.time_base.split("/").map(Number);
  packets.sort((a, b) => a.pts - b.pts);
  for (const [i, packet] of packets.entries()) {
    assert.equal(packet.pts * num * fps, i * den, "映像の表示時刻がずれています " + i);
  }
  assert(Math.abs(+v.duration - next / fps) < 0.034 && Math.abs(+a.duration - next / fps) < 0.034);
  assert.equal(+a.sample_rate, rate);
  assert.equal(a.channels, 2);
  const index = chapters(clips);
  assert.equal(info.chapters.length, index.length);
  for (const [i, c] of index.entries()) {
    assert.equal(info.chapters[i].tags.title, c.title);
    assert(Math.abs(+info.chapters[i].start_time - c.start / fps) < 0.003);
  }
  const story = sample ? null : inspectStory(p, clips);
  const audio = inspectAudio(clips, movie);
  const video = await inspectVideo(clips, dir);
  const layout: { id: string; minText: number; minCaption: number }[] = file("layout");
  const small = layout.filter((x) => x.minText < 26 || x.minCaption < 42);
  const summary = {
    cuts: clips.length,
    chapters: index.length,
    time: stamp(next),
    frames: next,
    timestamps: packets.length,
    voices: video.spoken,
    loudness: audio.loudness,
    truePeak: audio.peak,
    audio: audio.minCorr,
    body: video.body,
    sub: video.sub,
    small: small.length,
    motion: video.motion.candidates.length,
    jumps: video.motion.jumps.length,
    videoIssues: video.problems.length,
    audioIssues: audio.problems.length,
  };
  mkdirSync(root + "/qc", { recursive: true, mode: 0o700 });
  const ok =
    !audio.problems.length &&
    !video.problems.length &&
    !small.length &&
    audio.peak <= -1 &&
    audio.loudness <= -13 &&
    audio.loudness >= -20 &&
    !story?.warnings.length;
  const files = sample ? undefined : await fingerprints(root);
  writeFileSync(
    root + "/qc/" + (sample ? "sample" : "report") + ".json",
    JSON.stringify({ ok, summary, story, video, audio, small, files }, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(summary, story ?? "試写");
  if (!ok) process.exitCode = 1;
}
