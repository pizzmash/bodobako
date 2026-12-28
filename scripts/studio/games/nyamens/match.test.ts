import { strict as assert } from "node:assert";
import { test } from "node:test";
import { choices, game, needed } from "./game.js";
import { createRecord, Match, questions, verify, type Decision } from "./match.js";
import { packet } from "./packet.js";
import { buildReplay, project } from "./replay.js";

const ids = ["RED", "BLUE", "YELLOW", "GREEN", "PURPLE"];
const cast = Object.fromEntries(ids.map((id, i) => [id, { name: "赤青黄緑紫"[i], profile: "mock" }]));

function sample(seed = 0) {
  const record = createRecord(cast, "test", "dummy", "test");
  record.draw.seed = String(seed).padStart(64, "0");
  record.draw.epoch = 0;
  return new Match(record);
}

// 製品の卓に接続しない固定シードの回帰検査。送信順を席順と逆にしても同じになる。
export function mockMatch(seed: number) {
  const m = sample(seed);
  while (m.stage !== "done") {
    assert(m.turn < 300);
    const { state: s, stage } = m;
    let rest = needed(s);
    for (const id of [...m.waitingFor].reverse()) {
      const d: Decision = {};
      if (["ready", "confirm", "play", "vote"].includes(stage)) {
        const list = choices(s, id);
        assert(list.length > 0);
        d.move = list[0];
      }
      if (stage === "talk" || stage === "debate") d.publicSpeech = "提案します";
      if (stage === "ready") d.privateComment = "秘密の一言" + id;
      if (stage === "select") {
        const cards = s.hands[id].slice(0, s.okamiActive ? 1 : rest);
        rest -= cards.length;
        d.move = { type: "select-cards", cards };
      }
      if (stage === "interview") d.review = questions.map((_, i) => id + "への取材" + i);
      if (stage === "salon") d.publicSpeech = "お疲れさま";
      m.submit(id, m.turn, d);
    }
  }
  return m;
}

test("同時回答の隔離、二重送信や他人の手の拒否、再開時の本人の局面", () => {
  const m = sample();
  const [a, b] = m.waitingFor;
  const before = packet(m, b);
  assert.throws(() => m.submit(a, m.turn, { move: { type: "vote", target: b } }));
  assert.throws(() => m.submit(a, m.turn, { move: { type: "role-ready" }, publicSpeech: "不可" }));
  m.submit(a, m.turn, { move: { type: "role-ready" }, privateComment: "誰にも見せない" });
  assert.throws(() => m.submit(a, m.turn, { move: { type: "role-ready" } }));
  assert.deepEqual(packet(m, b), before);
  assert.deepEqual(packet(verify(structuredClone(m.record)), b), before);
  assert.throws(() => packet(m, a));
  for (const id of m.waitingFor) m.submit(id, m.turn, { move: { type: "role-ready" } });
  assert.throws(() => m.submit(b, 1, { move: { type: "roll-dice" } }));
  assert.throws(() => m.submit(b, m.turn, { move: { type: "roll-dice" } }));
  assert.equal(game.getCurrentPlayerId!(m.state), a);
});

test("選択のやり直し、合計調整、本人以外からの確定を拒否", () => {
  const m = sample();
  for (const id of m.waitingFor) m.submit(id, m.turn, { move: { type: "role-ready" } });
  while (m.stage === "play") m.submit(m.waitingFor[0], m.turn, { move: choices(m.state, m.waitingFor[0])[0] });
  assert.equal(m.stage, "talk");
  for (const id of m.waitingFor) m.submit(id, m.turn, { more: true });
  assert.equal(m.stage, "talk");
  for (const id of m.waitingFor) m.submit(id, m.turn, {});
  assert.equal(m.stage, "select");
  if (!m.state.okamiActive)
    for (const id of m.waitingFor) m.submit(id, m.turn, { move: { type: "select-cards", cards: [] } });
  assert.equal(m.stage, "select");
  let rest = needed(m.state);
  const [a, b] = m.waitingFor;
  assert.throws(() => m.submit(a, m.turn, { move: { type: "select-cards", cards: m.state.hands[b] } }));
  for (const id of m.waitingFor) {
    const cards = m.state.hands[id].slice(0, m.state.okamiActive ? 1 : rest);
    m.submit(id, m.turn, { move: { type: "select-cards", cards } });
    rest -= cards.length;
  }
  assert.equal(m.stage, "confirm");
  assert.throws(() => m.submit(m.table.ids.find(id => !m.waitingFor.includes(id))!, m.turn,
    { move: { type: "confirm-submission" } }));
  m.submit(m.waitingFor[0], m.turn, { reopen: true, publicSpeech: "選び直そう" });
  assert.equal(m.stage, "select");
});

test("開票前の個別取材と感想戦を分け、全視点に他席の手札・コメントを混ぜない", () => {
  const { record } = mockMatch(1);
  const m = verify(record, t => {
    for (const id of t.waitingFor) {
      const p = packet(t, id);
      if (p.stage === "interview") {
        assert(!("votes" in p || "roles" in p || "result" in p || "outcome" in p || "interviews" in p));
        assert(!JSON.stringify(p).includes("への取材"));
      }
      if (p.stage === "salon") assert("roles" in p && p.roles && p.outcome);
    }
  });
  assert(m.state.votes);
  const replay = buildReplay(record);
  for (const viewer of ["", ...ids]) {
    const rows = project(replay, viewer);
    for (const row of rows) {
      if (row.log?.stage !== "salon") {
        assert(!row.roles && !row.result);
        assert(Object.keys(row.votes ?? {}).every(id => id === viewer));
      }
      for (const id of ids.filter(id => id !== viewer)) {
        assert.equal(typeof row.hands[id], "number");
        assert.equal(typeof row.selected[id], "number");
        assert(!JSON.stringify(row).includes("秘密の一言" + id));
      }
    }
  }
  const changed = structuredClone(record);
  changed.rounds[1].digest = "";
  assert.throws(() => verify(changed), /不一致/);
});

test("連続イベント・投票・補充を含む全手を shared で再生し、途中から再開できる", () => {
  const types = new Set();
  for (let i = 0; i < 12; i++) {
    const { record } = mockMatch(i);
    const r = buildReplay(JSON.parse(JSON.stringify(record)));
    for (const round of r.rounds) for (const step of round.steps) types.add(step.move.type);
    const mid = Math.floor(record.rounds.length / 2);
    const m = verify({ ...record, rounds: record.rounds.slice(0, mid) });
    assert.deepEqual(m.state, r.positions[mid]);
  }
  assert.equal(types.size, 9);
});
