import { summarize } from "./stats.js";
import { checkPackets } from "./coverage.js";
import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { hellapagosCards } from "../../../../packages/shared/src/games/hellapagos/cards.js";
import { replayGame } from "../../../../packages/shared/src/testing/replay.js";
import { game, runtime, start, type Move, type State, type View } from "./game.js";
import { digest } from "../../core/digest.js";
import { verify, type RecordFile, type Reply, type Stage } from "./match.js";

export interface Moment {
  turn: number;
  stage: Stage | "start";
  position: number;
  id?: string;
  reply?: Reply;
  move?: Move;
  messages: string[];
  trust: Record<string, Record<string, number>>;
}
export interface Position {
  state: State;
  views: Record<string, View>;
}
export interface Replay {
  game: "hellapagos";
  version: string;
  draw: RecordFile["draw"];
  ids: string[];
  positions: Position[];
  timeline: Moment[];
  result: ReturnType<NonNullable<typeof game.getResult>>;
}

export function buildReplay(record: RecordFile): Replay {
  const match = verify(record);
  assert.equal(match.stage, "done", "収録が完了していません");
  const { ids, rng, state } = start(record.draw);
  const positions: Position[] = [];
  const timeline: Moment[] = [];
  let trust: Moment["trust"] = {};
  let s = state;
  function savePosition() {
    positions.push({ state: s, views: Object.fromEntries([...ids, ""].map(id => [id, game.getPlayerView(s, id)])) });
  }
  savePosition();
  timeline.push({ turn: 0, position: 0, stage: "start", messages: [], trust });
  for (const [j, r] of record.rounds.entries()) {
    const turn = j + 1, stage = r.stage;
    for (const reply of r.replies) {
      const { id, publicSpeech, privateComment, review, emotion } = reply;
      if (reply.trust) trust = { ...trust, [id]: { ...trust[id], ...reply.trust } };
      if (publicSpeech || privateComment || review || emotion || reply.trust)
        timeline.push({ turn, stage, position: positions.length - 1, id, reply, trust, messages: [] });
    }
    for (const { playerId: id, move } of r.moves) {
      const before = s.board.log[0]?.seq ?? 0;
      s = game.applyMove(s, move, id, rng);
      savePosition();
      const messages = s.board.log.filter(e => e.seq > before).reverse().map(e => e.playerId + " " + e.message);
      timeline.push({ turn, stage, position: positions.length - 1, id, move, trust, messages });
    }
    assert.equal(digest(s), r.digest, "局面が異なります");
  }
  const replayed = replayGame(game, {
    playerIds: ids, seed: 0, steps: record.rounds.flatMap(r => r.moves),
  }, runtime(record.draw));
  assert.deepEqual(replayed, match.state, "shared の再生結果が異なります");
  assert.deepEqual(s, replayed);
  return { game: record.game, version: record.version, draw: record.draw, ids, positions, timeline, result: game.getResult!(s) };
}

export function readRecord(name: string): RecordFile {
  if (!/^[\w-]+$/.test(name)) throw Error("収録名を指定してください");
  return JSON.parse(readFileSync(`.studio/${name}/record.json`, "utf8"));
}

export function project(replay: Replay, viewer: string) {
  const editor = viewer === "*";
  if (viewer && !editor && !replay.ids.includes(viewer)) throw Error("指定の席がありません");
  const rows = [];
  let last = "";
  for (const [index, e] of replay.timeline.entries()) {
    const { state, views } = replay.positions[e.position];
    const view = views[editor ? "" : viewer];
    const me = editor || e.id === viewer;
    const reply = me ? e.reply : undefined;
    const speech = e.reply?.publicSpeech;
    const next = JSON.stringify(view);
    if (!editor && !speech && !reply && next === last && !e.messages.length) continue;
    last = next;
    rows.push({
      index: editor ? index : rows.length, view, stage: e.stage, speech,
      who: (me || speech) ? e.id : undefined,
      privateComment: reply?.privateComment, emotion: reply?.emotion, review: reply?.review,
      trust: editor ? e.trust : viewer ? e.trust[viewer] : undefined,
      move: me ? e.move : undefined, messages: e.messages,
      full: editor ? state : undefined,
      // 編集者だけが、同じイベントを保ったまま視点を切り替えられる。
      perspectives: editor ? views : undefined,
    });
  }
  return rows;
}

export function writeReplay(record: RecordFile, folder: string) {
  const replay = buildReplay(record);
  const coverage = checkPackets(record);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const save = (path: string, data: string) => writeFileSync(folder + "/" + path, data, { mode: 0o600 });
  save("replay.json", JSON.stringify(replay));
  save("stats.json", JSON.stringify(summarize(replay), null, 2));
  save("verification.json", JSON.stringify(coverage, null, 2));
  const template = readFileSync("scripts/studio/games/hellapagos/player.html", "utf8");
  const cards = Object.fromEntries(Object.entries(hellapagosCards).map(([k, v]) => [k, v.name]));
  for (const viewer of ["*", "", ...replay.ids]) {
    const data = JSON.stringify({ viewer, cards, ids: replay.ids, rows: project(replay, viewer) });
    // 台詞を HTML として解釈させず、file:// でも単一ファイルで再生できるようにする。
    const payload = gzipSync(data).toString("base64");
    save((viewer === "*" ? "editor" : viewer || "spectator") + ".html", template.replace("REPLAY_DATA", payload));
  }
  return { positions: replay.positions.length, events: replay.timeline.length, result: replay.result };
}
