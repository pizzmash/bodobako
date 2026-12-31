import assert from "node:assert/strict";
import { test } from "node:test";
import { finish, sample, speak } from "./fixture.js";
import { game } from "./game.js";
import { createRecord, verify } from "./match.js";
import { packet } from "./packet.js";
import { buildReplay, project } from "./replay.js";

test("タイムボムの5席全員が自分の内訳だけを受け取り、同時発言と秘密を分離する", () => {
  assert.throws(() => createRecord({}, "v", "m", "e"));
  const m = sample(), [a, b] = m.table.ids;
  for (const id of m.table.ids) {
    const p = packet(m, id);
    assert("own" in p);
    assert.deepEqual(p.own.counts, game.getPlayerView(m.state, id).myCounts);
    for (const row of Object.values(p.board.uncut)) assert.deepEqual(row, [1, 2, 3, 4, 5]);
    assert(!JSON.stringify(p).includes(m.record.draw.seed));
  }
  const before = packet(m, b);
  m.submit(a, 1, { publicSpeech: "届く", privateComment: "秘密" });
  assert.throws(() => m.submit(a, 1, {}));
  assert.throws(() => packet(m, a));
  assert.deepEqual(packet(m, b), before);
  assert.deepEqual(packet(verify(structuredClone(m.record)), b), before);
  speak(m);
  assert.match(JSON.stringify(packet(m, b)), /届く/);
  assert.doesNotMatch(JSON.stringify(packet(m, b)), /秘密/);
  assert.throws(() => m.submit(a, 1, {}));
  assert.throws(() => m.submit(a, 2, { to: b }));
  assert.throws(() => m.submit(a, 2, { publicSpeech: "反則\n" }));
  assert.throws(() => m.submit(a, 2, { targetId: b, position: 1 }));
});

test("追加質問は係から1席へ1回。質問・回答で切断回数は進まない", () => {
  const m = sample(), [a, b, c] = m.table.ids;
  speak(m); speak(m);
  assert.equal(m.stage, "choose");
  assert.throws(() => m.submit(b, m.turn, { targetId: c, position: 1 }));
  assert.throws(() => m.submit(a, m.turn, { targetId: a, position: 1 }));
  assert.throws(() => m.submit(a, m.turn, { targetId: b, position: 0 }));
  assert.throws(() => m.submit(a, m.turn, { id: b, targetId: c, position: 1 }));
  const question = { publicSpeech: "本当？", ask: true, to: b };
  assert.throws(() => m.submit(a, m.turn, { ...question, position: 1 }));
  m.submit(a, m.turn, question);
  assert.deepEqual(m.waitingFor, [b]);
  assert.throws(() => m.submit(c, m.turn, {}));
  m.submit(b, m.turn, { publicSpeech: "本当だよ。", to: a });
  assert.throws(() => m.submit(a, m.turn, question));
  assert.equal(m.state.board.history.length, 0);
  m.submit(a, m.turn, { targetId: b, position: 3 });
  assert.equal(m.state.board.history.length, 1);
  assert.match(JSON.stringify(packet(m, c)), /本当だよ/);
  assert.deepEqual(verify(structuredClone(m.record)).state, m.state);
});

for (const reason of ["爆発", "時間切れ", "完全解除"] as const) test("手と全視点、取材後の開示を検算 " + reason, () => {
  const record = finish(reason);
  const r = buildReplay(record);
  assert.equal(r.result.reason, reason);
  if (reason === "時間切れ") assert.equal(r.cuts.length, 20);
  const t = r.rounds.findIndex(round => round.stage === "interview");
  const spectator = project(r, "");
  assert(!JSON.stringify(spectator).includes("本人専用"));
  assert(!JSON.stringify(spectator).includes("取材"));
  assert(spectator[t+1].rows.every(p => !p.role && !p.counts));
  assert(spectator[t+2].rows.every(p => p.role && !p.counts));
  for (const id of r.ids) {
    const rows = project(r, id);
    for (const p of rows[t+1].rows) {
      assert.equal(!!p.role, p.id === id);
      assert.equal(!!p.counts, p.id === id);
    }
    assert.equal(rows[t+1].notes!.length, 1);
    assert.equal(rows[t+1].notes![0].id, id);
    for (const row of rows) for (const seat of row.rows)
      assert.deepEqual(seat.wires, game.getPlayerView(r.positions[row.turn], id).seats.find(s => s.id === seat.id)!.wires);
  }
  const partial = verify({ ...record, rounds: record.rounds.slice(0, t) });
  assert.throws(() => buildReplay(partial.record));
  const [a,b] = partial.waitingFor;
  partial.submit(a, partial.turn, { review: ["未公開", "あ", "い"] });
  const p = packet(partial, b);
  assert(!("roles" in p || "outcome" in p || "interviews" in p));
  assert(!JSON.stringify(p).includes("未公開"));
  record.rounds[r.cuts[0] - 1].digest = "変更";
  assert.throws(() => verify(record), /記録不一致/);
});
