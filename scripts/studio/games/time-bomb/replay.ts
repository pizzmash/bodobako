import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { replayGame } from "../../../../packages/shared/src/testing/replay.js";
import { digest } from "../../core/digest.js";
import { runtime } from "../../core/draw.js";
import { game, roles, type State } from "./game.js";
import { verify, type RecordFile, type Round } from "./match.js";
import { packet, publicSpeech } from "./packet.js";

export interface Replay {
  ids: string[];
  names: Record<string, string>;
  positions: State[]; // 0 が初期配札。回答 t の後は positions[t]。
  rounds: Round[];
  cuts: number[]; // 各切断が起きた回答番号 t
  result: NonNullable<State["board"]["outcome"]>;
  checks: { turns: number; cuts: number; packets: Record<string, number>; final: string };
}

export function buildReplay(record: RecordFile): Replay {
  const positions: State[] = [];
  const packets: Record<string, number> = {};
  const m = verify(record, match => {
    positions.push(match.state);
    for (const id of match.participants) {
      const p = packet(match, id);
      assert.equal(p.id, id);
      assert(!JSON.stringify(p).includes(record.draw.seed));
      if (p.stage !== "salon") {
        assert(!("roles" in p || "outcome" in p || "interviews" in p));
        assert("own" in p);
        assert.equal(p.own.role, roles[match.state.seats.find(s => s.id === id)!.role!]);
        assert.deepEqual(p.own.counts, game.getPlayerView(match.state, id).myCounts);
      }
      packets[id] = (packets[id] ?? 0) + 1;
    }
  });
  assert.equal(m.stage, "done", "取材と感想戦が終わっていません");
  const ids = m.table.ids, rounds = record.rounds;
  const cuts = rounds.flatMap((r, i) => r.step ? [i + 1] : []);
  const steps = [m.table.deal, ...cuts.map(t => rounds[t - 1].step!)];
  const replayed = replayGame(game, { seed: 0, playerIds: ids, steps }, runtime(record.draw));
  assert.deepEqual(m.state, replayed, "shared の再生結果が異なります");
  positions.push(replayed);
  return { ids, names: Object.fromEntries(ids.map(id => [id, record.cast[id].name])),
    positions, rounds, cuts, result: replayed.board.outcome!,
    checks: { turns: rounds.length, cuts: cuts.length, packets, final: digest(replayed) } };
}

export function project(r: Replay, viewer: string) {
  const editor = viewer === "*";
  if (!editor && viewer && !r.ids.includes(viewer)) throw Error("未登録の視点です");
  return r.positions.map((s, turn) => {
    const round = r.rounds[turn - 1];
    const v = game.getPlayerView(s, viewer);
    const open = editor || round?.stage === "salon";
    const b = v.board;
    return {
      turn, stage: round?.stage, round: b.round, cutter: b.cutterId, defused: b.defused,
      reason: b.outcome?.reason, history: b.history, talk: round ? publicSpeech(round) : [],
      rows: v.seats.map(p => ({
        id: p.id, role: open || viewer === p.id ? s.seats.find(seat => seat.id === p.id)!.role : undefined,
        wires: p.wires, counts: editor || viewer === p.id ? game.getPlayerView(s, p.id).myCounts : undefined,
      })),
      notes: round?.replies.flatMap(p => (editor || p.id === viewer) && (p.privateComment || p.review)
        ? [{ id: p.id, note: p.privateComment, answers: p.review }] : []),
      result: open ? b.outcome : undefined,
    };
  });
}

export function writeReplay(record: RecordFile, folder: string) {
  const r = buildReplay(record);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const save = (file: string, text: string) => writeFileSync(folder + "/" + file, text, { mode: 0o600 });
  save("replay.json", JSON.stringify(r));
  save("verification.json", JSON.stringify(r.checks, null, 2));
  const template = readFileSync("scripts/studio/games/time-bomb/player.html", "utf8");
  for (const viewer of ["*", "", ...r.ids]) {
    const views = viewer === "*" ? ["*", "", ...r.ids] : [viewer];
    const data = { viewer, names: r.names, rows: Object.fromEntries(views.map(id => [id, project(r, id)])) };
    save((viewer === "*" ? "editor" : viewer || "spectator") + ".html",
      template.replace("REPLAY_DATA", gzipSync(JSON.stringify(data)).toString("base64")));
  }
  return r.checks;
}
