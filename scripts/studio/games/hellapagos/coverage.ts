import { strict as assert } from "node:assert";
import { game } from "./game.js";
import { digest } from "../../core/digest.js";
import { Match, questions, type RecordFile } from "./match.js";
import { packet } from "./packet.js";

// 保存した応募順・配札・回答から、各人への応答直前の画面を再構成する。
// パケットそのものをログに保存する必要はない。検査結果は件数だけ保存する。
export function checkPackets(record: RecordFile) {
  const m = new Match({ ...record, rounds: [], waiting: [] });
  const { ids } = m.table;
  const counts = Object.fromEntries(ids.map(id => [id, {
    packets: 0, boardViews: 0, speech: 0, privateLines: 0, trustUpdates: 0,
    interview: 0, salon: 0, moves: 0, voteViews: 0, revealed: 0,
  }]));
  const interviews = new Set<string>();
  const messages = new Set<string>();
  let fullReveal = 0;
  const confirmations = new Set<string>();
  for (const [idx, round] of record.rounds.entries()) {
    const original = new Map(m.waitingFor.map(id => [id, packet(m, id)]));
    const present = new Set(round.replies.map(r => r.id));
    assert.deepEqual(present, new Set(original.keys()), "回答者の不一致");
    for (const { id, at, ...decision } of round.replies) {
      const count = counts[id];
      const page = packet(m, id);
      assert.deepEqual(page, original.get(id), "同時入力の途中で他者の回答が伝わっています");
      assert.equal(page.id, id);
      assert.equal(page.turn, idx + 1);
      assert.equal(page.stage, round.stage);
      count.packets++;
      if (page.role) assert.deepEqual(page.role, record.cast[id]);
      for (const msg of (page.updates ?? []) as string[]) {
        assert(messages.has(msg) || msg === "あなたの操作は状況変化で保留。未実行です。",
          "公開履歴に由来しない差分があります");
      }
      if (round.stage !== "salon") {
        assert(!page.reveal && !page.review);
        const data = JSON.stringify(page);
        assert(!data.includes(record.draw.seed));
        assert(!/"(?:hands|votes|serial|seed|deck|waiting|privateComment|cast|replies|draw)"\s*:/.test(data),
          "本人宛のデータに収録用の項目が含まれています");
      }
      if (round.stage === "ready") {
        assert(decision.ruleCheck);
        assert.deepEqual(page.role, record.cast[id]);
        confirmations.add(id);
      } else if (round.stage === "interview") {
        assert.equal(decision.review?.length, questions.length);
        count.interview = decision.review!.length;
        interviews.add(id);
      } else if (round.stage === "salon") {
        assert.equal(interviews.size, ids.length);
        if (page.reveal) {
          if (!fullReveal) fullReveal = idx + 1;
          assert.equal(idx + 1, fullReveal);
          const reveal = page.reveal as { id: string; profile: string; hands: unknown[];
            interview: string[]; privateComments: [number, string][] }[];
          assert.deepEqual(reveal.map(p => p.id), ids);
          for (const p of reveal) {
            assert.equal(p.profile, record.cast[p.id].profile);
            assert(p.hands.length);
            assert.equal(p.interview.length, questions.length);
            assert.deepEqual(p.privateComments, m.record.rounds.flatMap((r, i) =>
              r.replies.flatMap(a => a.id === p.id && a.privateComment ? [[i + 1, a.privateComment]] : [])));
          }
          count.revealed++;
        }
        if (decision.publicSpeech) count.salon++;
      } else {
        const view = game.getPlayerView(m.state, id);
        assert.equal(page.me, view.me);
        assert.equal(page.myVote, view.myVote);
        assert.deepEqual(page.peeks, view.peeks);
        assert.deepEqual(page.trades, view.trades);
        assert.deepEqual(page.reservations, view.reservations);
        assert.deepEqual((page.hand as string[]).map(s => s.split(" ", 2)),
          view.hand.map(c => [String(c.key), c.kind]));
        const board = page.board as Record<string, unknown>;
        const { seats: _seats, log: _log, match: _match, actionResult: _action, ...rest } = view.board;
        const { seats, ...actual } = board;
        assert.deepEqual(actual, rest);
        assert.deepEqual((seats as unknown[][]).map(s => [s[0], s[2]]), ids.map((id, i) => [id, view.counts[i]]));
        if (view.board.phase === "vote" || view.board.phase === "crystal") count.voteViews++;
        count.boardViews++;
        if (decision.publicSpeech) count.speech++;
        if (decision.privateComment) count.privateLines++;
        if (decision.trust) count.trustUpdates += Object.keys(decision.trust).length;
      }
      m.submit(id, idx + 1, decision, at);
    }
    assert.deepEqual(m.record.rounds[idx], round);
    for (const { id, publicSpeech } of round.replies) if (publicSpeech) messages.add(id + "「" + publicSpeech + "」");
    for (const msg of round.messages) messages.add(msg);
    for (const step of round.moves) counts[step.playerId].moves++;
  }
  assert.equal(m.stage, "done");
  assert.equal(confirmations.size, ids.length);
  assert(Object.values(counts).every(row => row.revealed === 1));
  return { version: record.version, model: record.model, effort: record.effort,
    rounds: record.rounds.length, turnsChecked: Object.values(counts).reduce((n, p) => n + p.packets, 0),
    firstRevealTurn: fullReveal, interviewTurn: 1 + record.rounds.findIndex(r => r.stage === "interview"),
    finalState: digest(m.state), counts };
}
