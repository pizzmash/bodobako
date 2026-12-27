import { mkdirSync, writeFileSync } from "node:fs";
import { finishedFixture } from "../fixture.js";
import { buildReplay } from "../replay.js";
import { render } from "./render.js";
import type { Shot } from "./script.js";

async function sample() {
  const record = finishedFixture();
  const lines = record.rounds.filter(r => r.stage === "play" && r.moves[0]?.move.type === "act");
  lines[1].replies.find(r => r.id === "B")!.publicSpeech = "僕の分は、心配しなくていい。";
  lines[2].replies.find(r => r.id === "E")!.publicSpeech = "ありがとう！明日は私が頑張るね。";
  const replay = buildReplay(record);
  const quote = (text: string) => replay.timeline.findIndex(e => e.reply?.publicSpeech === text);
  const firstVote = replay.timeline.findIndex(e => replay.positions[e.position].state.board.phase === "rescue");
  const loss = replay.timeline.findIndex(e => e.move?.type === "concede");
  const edit: Shot[] = [
    { scene: "title", event: 0, title: "試写用映像", detail: "無人島へ。", text: "これは、テストデータを使った試写です。", effect: "splash" },
    { scene: "day", event: 1, text: "一日目は雨。水汲み一回で、二人分です。", transition: true },
    { scene: "table", event: 2, source: "publicSpeech", text: "今日は雨だね。" },
    { scene: "aside", event: 2, source: "privateComment", text: "実は斧がある。", effect: "card" },
    { scene: "action", event: 3, text: "アルタイルは水を二つ確保。", detail: "水　＋２", effect: "splash" },
    { scene: "duet", partner: "E", event: quote("僕の分は、心配しなくていい。"), source: "publicSpeech", text: "僕の分は、心配しなくていい。" },
    { scene: "table", event: quote("ありがとう！明日は私が頑張るね。"), source: "publicSpeech", text: "ありがとう！明日は私が頑張るね。", mood: "happy" },
    { scene: "day", event: quote("明日は食料を集めよう。"), text: "そして、二日目。", transition: true, effect: "wind" },
    { scene: "table", event: quote("明日は食料を集めよう。"), text: "明日は食料を集めよう。", source: "publicSpeech" },
    { scene: "table", event: quote("食料、あと二人分か。"), text: "食料、あと二人分か。", source: "publicSpeech", music: "tension" },
    { scene: "vote", event: firstVote - 1, text: "食料が足りず、投票へ。", effect: "vote" },
    { scene: "vote", event: firstVote, text: "一票ずつ、見ていきましょう。", label: "一斉開票", hold: 3, effect: "bell" },
    { scene: "exit", event: loss, text: "ベガが脱落します。", detail: "食料不足", effect: "thud" },
    { scene: "credits", event: replay.timeline.length - 1, music: "sunset", title: "試写用映像", detail: "音声合成　VOICEVOX Nemo", text: "ここまでが、試写用の映像です。", pause: 1 },
  ];
  const folder = ".studio/sample";
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeFileSync(folder + "/record.json", JSON.stringify(record));
  writeFileSync(folder + "/edit.json", JSON.stringify(edit, null, 2));
  await render(replay, edit, folder + "/film");
}
void sample();
