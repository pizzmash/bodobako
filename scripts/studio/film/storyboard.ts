import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { buildReplay, readRecord } from "../replay.js";
import { captureBoards } from "./board.js";
import { Director } from "./director.js";
import { checkTimeline, labelBounds } from "./inspect.js";
import { loadAssets, type Paint, W, H } from "./paint.js";
import { captionCues, choiceDelay, colorTable, fps, muzzleTime, resultFrame, type Clip } from "./script.js";

// 静止画で文字の大きさと位置を点検。締め切りやフェードの影響を避け、発話中を選ぶ。
class Proof extends Director {
  small: string[] = [];
  override text(...args: Parameters<Paint["text"]>) {
    const [value, x, y, , , align, font] = args;
    const px = super.text(...args);
    const width = this.g.measureText(String(value)).width;
    const left = x - (align === "right" ? width : align === "left" ? 0 : width / 2);
    const box = labelBounds(this.g.getTransform(),left,y,width,px);
    const caption = (box.top+box.bottom)/2 >= 865 && (!colorTable(this.replay.ids) || box.left > 280);
    if (String(value).trim() && (box.px < (caption ? 57 : font === "Digits" ? 24 : 26) ||
        box.left < 8 || box.right > W - 8 || box.top < 0 || box.bottom >= H))
      this.small.push(`${Math.floor(box.px)}px ${value}`);
    return px;
  }
}

async function main() {
  const [name, mode = "draft"] = process.argv.slice(2);
  if (mode !== "draft" && mode !== "movie") throw Error("draft | movie");
  const replay = buildReplay(readRecord(name));
  const root = ".studio/" + name;
  const film = root + "/film", output = root + "/qc/" + mode;
  const shots: Clip[] = JSON.parse(readFileSync(film + "/timeline.json", "utf8"));
  checkTimeline(replay, shots, readFileSync(film + "/subtitles.srt", "utf8"));
  mkdirSync(output, { recursive: true, mode: 0o700 });
  const moments = shots.map(c => c.start + Math.min(c.frames - 1, c.lead + Math.floor((c.voiceFrames || c.frames - c.lead) * .69)));
  const width = 448, height = 252, columns = 3, rows = 4, page = rows * columns;
  const pages = Math.ceil(shots.length / page);
  console.log(shots.length + "カット " + pages + "枚");
  if (mode === "movie") {
    // 実際に書き出した MP4 を復号し、台本と同じフレームで縮小一覧を作る。
    const select = "select='" + moments.map(n => "eq(n," + n + ")").join("+") + "'";
    const tile = "scale=" + width + ":" + height + ",tile=" + columns + "x" + rows + ":padding=2:margin=2";
    execFileSync("ffmpeg", ["-v","error","-y","-threads","6","-i",film + "/movie.mp4","-an","-vf",select + "," + tile,
      "-vsync","0","-q:v","2",output + "/%03d.jpg"]);
    return;
  }
  await loadAssets(colorTable(replay.ids));
  const boards = await captureBoards(replay, shots, film);
  const d = new Proof(replay, new Map(await Promise.all([...boards].map(
    async ([event, file]) => [event, await loadImage(file)] as const))));
  const sheet = createCanvas(columns * (width + 2) + 2, rows * (height + 2) + 2);
  const g = sheet.getContext("2d");
  const review = [];
  for (const [i, shot] of shots.entries()) {
    if (i % page === 0) { g.fillStyle = "black"; g.fillRect(0, 0, sheet.width, sheet.height); }
    // 一覧の代表画像に写らない札名も、解説の切り替えごとに検査する。
    const times = shot.highlights?.map(mark=>mark.at+.05) ?? [];
    if (shot.captionCuts) times.push(...captionCues(shot).map(cue=>(cue.begin+1)/fps));
    if (shot.flipAt !== undefined) times.push(shot.flipAt-.24,shot.flipAt+.24);
    if(shot.narrateAt!==undefined)times.push(Math.max(0,(shot.lead-1)/fps));
    if(shot.scene==="shoot")times.push(muzzleTime-1/fps,muzzleTime+.4);
    if(shot.narrateAt==="result")times.push(Math.max(0,choiceDelay(shot)-.09),(resultFrame(replay,shot)+7)/fps);
    for (const time of times) {
      d.small=[];
      const frame = Math.min(shot.frames-1,Math.round(time*fps));
      d.frame(shot,frame);
      if (d.small.length) review.push({index:i, event:shot.event, scene:shot.scene, frame, labels:d.small});
    }
    d.small = [];
    const frame = d.frame(shot, moments[i] - shot.start);
    if (d.small.length) review.push({ index: i, event: shot.event, scene: shot.scene, labels: d.small });
    g.drawImage(frame, (i % columns) * (width + 2) + 2, Math.floor((i % page) / columns) * (height + 2) + 2,
      width, height);
    if ((i + 1) % page === 0 || i === shots.length - 1)
      writeFileSync(output + "/" + String(1 + Math.floor(i / page)).padStart(3, "0") + ".jpg", sheet.toBuffer("image/jpeg", 95));
  }
  const summary = { minCaption: d.minCaption, review };
  writeFileSync(root + "/qc/labels.json", JSON.stringify(summary, null, 2));
  console.log("字幕最小サイズ", d.minCaption, "要目視確認", review.length);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
