import { mkdirSync, writeFileSync } from "node:fs";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { captureBoards } from "./board.js";
import { finishedFixture } from "../fixture.js";
import { buildReplay } from "../replay.js";
import { Director } from "./director.js";
import { loadAssets } from "./paint.js";
import { actor, scenes, type Clip } from "./script.js";

async function main() {
  const replay = buildReplay(finishedFixture(true));
  const dir = ".studio/preview";
  mkdirSync(dir, { recursive: true });
  await loadAssets();
  const boards = await captureBoards(replay, [{ event: 3, scene: "board", text: "" }], dir);
  const director = new Director(replay, new Map([[3, await loadImage(boards.get(3)!)]]));
  const contact = createCanvas(1440, 270 * Math.ceil(scenes.length / 3));
  const g = contact.getContext("2d");
  for (const [i, scene] of scenes.entries()) {
    const event = scene === "card" ? replay.timeline.findIndex(e => e.move?.type === "use") :
      scene === "roll" ? replay.timeline.findIndex(e => e.move?.type === "act" && e.move.action === "chop") :
      scene === "board" ? 3 : scene === "vote" ? replay.timeline.findIndex(e => replay.positions[e.position].state.board.phase === "rescue") :
      ["result", "stats", "trust", "interview", "ending", "credits", "ledger", "history"].includes(scene) ? replay.timeline.length - 1 :
      scene === "exit" ? replay.timeline.findIndex(e => e.move?.type === "concede") :
      scene === "action" ? replay.timeline.findIndex(e => e.move?.type === "act" && e.move.action === "water") : scene === "aside" ? 2 : 5;
    const focus = scene === "aside" || scene === "history" ? "D" : replay.timeline[event].id ?? "C";
    const clip: Clip = { scene, event, focus, speaker: ["table","aside","interview","duet","hook"].includes(scene) ? actor(focus) : "NARRATOR",
      text: scene === "table" ? "明日の分の水もほしいよね。" : "あのとき、私が水を出していたら、みんなで島を出られたのかな。",
      source: scene === "aside" ? "privateComment" : scene === "interview" ? "review" : undefined,
      start: 0, frames: 120, audio: "", lead: 4, voiceFrames: 105, amplitude: Array(115).fill(.6), music: "island", rule: "action",
      partner: scene === "duet" ? "C" : undefined,
      label: scene === "board" ? "水" : undefined,
      title: ({ profile: "仲間を支える", rule: "１日に１回、行動を選ぶ", board: "いまの共有物資", hook: "最後の一票", interview: "誰を信じた？",
        stats: "物資への貢献", trust: "最後に記録された信頼度", credits: "VOICEVOX Nemo" } as Record<string, string>)[scene],
      detail: scene === "action" ? "水　＋２" : undefined };
    const canvas = director.frame(clip, 63);
    writeFileSync(dir + "/" + scene + ".jpg", canvas.toBuffer("image/jpeg", 91));
    g.drawImage(canvas, i % 3 * 480, Math.floor(i / 3) * 270, 480, 270);
  }
  writeFileSync(dir + "/scenes.jpg", contact.toBuffer("image/jpeg", 94));
  console.log("字幕最小サイズ", director.minCaption);
}
void main();
