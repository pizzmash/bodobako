import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { replayGame } from "../../../../packages/shared/src/testing/replay.js";
import { digest } from "../../core/digest.js";
import { runtime } from "../../core/draw.js";
import { game, type State } from "./game.js";
import { verify, type RecordFile, type Round } from "./match.js";
import { packet, publicRound } from "./packet.js";

export interface Replay {
  ids: string[];
  names: Record<string, string>;
  positions: State[]; // 添字は完了した turn。0 が初期配札。
  rounds: Round[];
  result: NonNullable<State["result"]>;
  checks: { turns: number; moves: number; packets: Record<string, number>; final: string };
}

export function buildReplay(record: RecordFile): Replay {
  const positions: State[] = [];
  const packets: Record<string, number> = {};
  const match = verify(record, m => {
    positions.push(m.state);
    for (const id of m.participants) {
      const p = packet(m, id);
      const data = JSON.stringify(p);
      assert.equal(p.id, id);
      assert(!data.includes(record.draw.seed));
      if (p.stage !== "salon") {
        assert(!("roles" in p || "votes" in p || "outcome" in p));
        assert("own" in p);
        assert.deepEqual(p.own.hand, m.state.hands[id]);
        if (m.state.roles[id] === "nyamens") assert.deepEqual(p.own.partner, []);
      }
      packets[id] = (packets[id] ?? 0) + 1;
    }
  });
  assert.equal(match.stage, "done", "全員の感想戦が終わっていません");
  const ids = match.table.ids, rounds = record.rounds;
  const steps = rounds.flatMap(r => r.steps);
  const replayed = replayGame(game, { seed: 0, playerIds: ids, steps }, runtime(record.draw));
  assert.deepEqual(match.state, replayed, "shared の再生結果が異なります");
  positions.push(replayed);
  return { ids, names: Object.fromEntries(ids.map(id => [id, record.cast[id].name])),
    positions, rounds, result: replayed.result!,
    checks: { turns: rounds.length, moves: steps.length, packets, final: digest(replayed) } };
}

// 編集者以外は必要な表示項目を列挙。開票前の取材にも終了画面の情報を持ち込まない。
export function project(r: Replay, viewer: string) {
  const editor = viewer === "*";
  if (!editor && viewer && !r.ids.includes(viewer)) throw Error("未登録の視点です");
  return r.positions.map((s, turn) => {
    const round = r.rounds[turn - 1];
    const v = game.getPlayerView(s, viewer);
    const open = editor || round?.stage === "salon";
    const mine = round?.replies.find(p => p.id === viewer);
    return {
      turn, phase: v.phase, duty: r.ids[v.repairDutyIndex], stock: v.drawPileCount, events: v.eventQueue,
      track: v.track, revealed: v.revealedCards, burned: v.burnedCards, dice: v.diceResult, wolf: v.okamiActive,
      hands: Object.fromEntries(r.ids.map(id => [id, editor || viewer === id ? s.hands[id] : v.otherHandCounts[id]])),
      selected: Object.fromEntries(r.ids.map(id => [id, editor || viewer === id ? s.selectedCards[id] ?? [] : v.otherSelectedCounts[id]])),
      role: viewer && !editor ? v.myRole : undefined,
      allies: viewer && !editor && v.myRole === "assassin" ? v.assassinIds.filter(p => p !== viewer) : undefined,
      votes: open ? v.votes : mine?.move?.type === "vote" ? { [viewer]: mine.move.target } : undefined,
      result: open ? v.result : undefined, roles: open ? v.revealedRoles : undefined,
      log: round && publicRound(round, turn),
      notes: (editor ? round?.replies : mine ? [mine] : [])?.flatMap(p => p.privateComment || p.review
        ? [{ id: p.id, comment: p.privateComment, review: p.review }] : []),
    };
  });
}

export function writeReplay(record: RecordFile, folder: string) {
  const r = buildReplay(record);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const save = (name: string, data: string) => writeFileSync(folder + "/" + name, data, { mode: 0o600 });
  save("replay.json", JSON.stringify(r));
  save("verification.json", JSON.stringify(r.checks, null, 2));
  const template = readFileSync("scripts/studio/games/nyamens/player.html", "utf8");
  for (const viewer of ["*", "", ...r.ids]) {
    const views = viewer === "*" ? ["*", "", ...r.ids] : [viewer];
    const data = { viewer, ids: r.ids, names: r.names, rows: Object.fromEntries(views.map(id => [id, project(r, id)])) };
    save((viewer === "*" ? "editor" : viewer || "spectator") + ".html",
      template.replace("REPLAY_DATA", gzipSync(JSON.stringify(data)).toString("base64")));
  }
  return r.checks;
}
