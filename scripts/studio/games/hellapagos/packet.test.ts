import { strict as assert } from "node:assert";
import { test } from "node:test";
import { fixture, ready, send, toBallot, toInterview } from "./fixture.js";
import { verify } from "./match.js";
import { packet } from "./packet.js";

test("全員が同じ目的で参加するときも個別の演技を指示せず、投票と割り込みの順を共有する", () => {
  const m = fixture();
  const profile = "対戦に自分が勝つことだけが目的。";
  for (const person of Object.values(m.record.cast)) person.profile = profile;
  for (const id of m.table.ids) {
    const page = packet(m, id);
    assert.deepEqual(page.role, { name: m.record.cast[id].name, profile });
    const directions = JSON.stringify([page.rules, page.format]);
    assert.doesNotMatch(directions, /演技|境遇|なりき/);
    assert.match(directions, /全員が同時に勝ち/);
    assert.match(directions, /手番外も札/);
    assert.match(directions, /投票は保留/);
    assert.match(directions, /リーダーから時計回りに処理/);
  }
});

test("人格・札・本音・信頼度・提出内容は本人用。会話の追加は1回まで", () => {
  const m = fixture();
  const first = JSON.stringify(packet(m, "D"));
  assert(first.includes("テスト席D"));
  assert(!first.includes("テスト席C") && !first.includes(m.record.draw.seed));
  ready(m);
  send(m, { C: { action: "advance" } });
  assert.equal(m.stage, "talk");
  assert.throws(() => m.submit("A", m.turn, { action: "advance" }));
  send(m, { D: { publicSpeech: "みんな聞いて", privateComment: "内心は不安", trust: { A: 77 }, more: true } });
  assert.equal(m.stage, "talk");
  const other = JSON.stringify(packet(m, "A"));
  assert(other.includes("みんな聞いて") && !other.includes("内心は不安"));
  assert(!other.includes("coconut") && !other.includes("77"));
  assert.deepEqual(packet(m, "D").trust, { A: 77 });
  send(m, { D: { more: true } });
  assert.equal(m.stage, "play");
  assert.equal(packet(m, "C").required, true);
  assert.equal(packet(m, "A").required, false);
  const v = toBallot();
  const before = packet(v, "D");
  v.submit("C", v.turn, { action: "vote A", publicSpeech: "今回は黙っておくよ。" });
  assert.deepEqual(packet(v, "D"), before);
  assert.throws(() => packet(v, "C"));
});

test("全員への取材が済むまで秘密を開示せず、感想戦は直前の発言を読んで行う", () => {
  const m = toInterview();
  assert.equal(m.stage, "interview");
  assert.equal(m.state.board.outcome?.reason, "全滅");
  const review = ["大変だった", "B", "C", "晴れた", "試験回答", "再戦する"];
  assert.throws(() => m.submit("A", m.turn, { review: review.slice(1) }));
  for (const id of ["A","B","D","E"]) m.submit(id, m.turn, { review });
  const last = JSON.stringify(packet(m, "C"));
  for (const secret of ["テスト席D", "実は斧がある", "試験回答"]) assert(!last.includes(secret));
  m.submit("C", m.turn, { review });
  assert.equal(m.stage, "salon");
  const reveal = JSON.stringify(packet(m, "C"));
  for (const secret of ["テスト席D", "実は斧がある", "試験回答"]) assert(reveal.includes(secret));
  send(m, { D: { publicSpeech: "あの斧、知ってた？" } });
  assert(JSON.stringify(packet(m, "B")).includes("あの斧、知ってた？"));
  send(m, { B: { publicSpeech: "知らなかった。" } });
  send(m);
  assert.equal(verify(JSON.parse(JSON.stringify(m.record))).stage, "done");
  assert.deepEqual(m.waitingFor, []);
});
