import { mkdirSync, writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { finishedFixture } from "../fixture.js";
import { buildReplay } from "../replay.js";
import { Director } from "./director.js";
import { loadAssets } from "./paint.js";
import { actor, scenes, type Clip } from "./script.js";

async function main() {
  const replay = buildReplay(finishedFixture());
  const dir = ".studio/preview";
  mkdirSync(dir, { recursive: true });
  await loadAssets();
  const director = new Director(replay);
  const contact = createCanvas(1440, 270 * 6);
  const g = contact.getContext("2d");
  for (const [i, scene] of scenes.entries()) {
    const event = scene === "vote" ? replay.timeline.findIndex(e => replay.positions[e.position].state.board.phase === "rescue") :
      ["result", "stats", "trust", "interview", "ending", "credits"].includes(scene) ? replay.timeline.length - 1 :
      scene === "exit" ? replay.timeline.findIndex(e => e.move?.type === "concede") :
      scene === "action" ? replay.timeline.findIndex(e => e.move?.type === "act") : scene === "aside" ? 2 : 5;
    const focus = scene === "aside" ? "D" : replay.timeline[event].id ?? "C";
    const clip: Clip = { scene, event, focus, speaker: ["table","aside","interview","duet","hook"].includes(scene) ? actor(focus) : "NARRATOR",
      text: scene === "table" ? "明日の分の水もほしいよね。" : "あのとき、私が水を出していたら、みんなで島を出られたのかな。",
      source: scene === "aside" ? "privateComment" : scene === "interview" ? "review" : undefined,
      start: 0, frames: 120, audio: "", lead: 4, voiceFrames: 105, amplitude: Array(115).fill(.6), music: "island", rule: "action",
      partner: scene === "duet" ? "C" : undefined,
      title: ({ profile: "仲間を支える", rule: "１日に１回、行動を選ぶ", hook: "最後の一票", interview: "誰を信じた？",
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
