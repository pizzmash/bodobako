import { strict as assert } from "node:assert";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fixture, ready, send, toBallot } from "./fixture.js";
import { game, legal, newDraw, parseAction } from "./game.js";
import { checkpoint, host, invitations, recover, tokenFor } from "../../core/host.js";
import { verify } from "./match.js";

test("席・山・初期状態が再現可能で、部外者、他人の札、重複や手番外の入力は通らない", () => {
  const m = fixture();
  assert.deepEqual(m.table.ids, ["C", "D", "B", "E", "A"]);
  assert.throws(() => newDraw(["A","B","A"]));
  assert.throws(() => m.submit("Z", 1, { ruleCheck: "test" }));
  ready(m);
  assert.throws(() => m.submit("A", m.turn, { action: "advance" }));
  assert.throws(() => m.submit("A", m.turn, { id: "C" }));
  assert.throws(() => m.submit("C", m.turn, { action: "use 8 equip" }));
  assert.throws(() => m.submit("C", m.turn, { action: "advance", trust: { C: 0 } }));
  m.submit("C", m.turn, { action: "advance" });
  assert.throws(() => m.submit("C", m.turn, { action: "advance" }));
  send(m);
  assert.throws(() => m.submit("C", m.turn - 1, {}));
  assert.equal(m.state.board.skies[0], 2);
  assert.deepEqual(verify(m.record).state, m.state);
});

test("譲渡・伏せ交換は当事者だけに提示し、割り込み後は手番の判断を再確認", () => {
  const m = fixture();
  ready(m);
  assert.equal(legal(m.state, "D").transfers.trade.E, 4);
  assert(!parseAction(m.state, "D", "trade E 5 5"));
  assert(!parseAction(m.state, "D", "give E 5 5"));
  send(m, { C: { action: "advance" }, D: { action: "trade E 1 5" } });
  assert.equal(m.state.board.phase, "dawn");
  assert.deepEqual(m.record.rounds.at(-1)?.deferred, ["C"]);
  assert.equal(game.getPlayerView(m.state, "C").trades.length, 0);
  const offer = game.getPlayerView(m.state, "E").trades[0];
  assert.equal(offer.keys, undefined);
  assert.equal(legal(m.state, "E").transfers.accept[offer.id], 1);
  send(m, { C: { action: "advance" }, E: { action: "accept " + offer.id + " 14" } });
  assert.equal(game.getPlayerView(m.state, "E").hand.at(-1)?.kind, "ticket");
  assert.equal(game.getPlayerView(m.state, "D").hand.at(-1)?.kind, "game");
  assert.deepEqual(verify(m.record).state, m.state);
});

test("解毒の申し出をマヒより先に適用し本人が受諾するまで待つ", () => {
  const m = fixture();
  ready(m);
  send(m, { C: { action: "advance" } });
  send(m);
  send(m, { C: { action: "chop 5" } });
  send(m, { C: { action: "advance" } });
  send(m, { D: { action: "chop 5" } });
  assert.equal(m.state.board.interrupt?.type, "snake");
  send(m);
  assert.deepEqual(legal(m.state, "E").choices, ["use 13 offerVenom"]);
  send(m, { D: { action: "takeHit" }, E: { action: "use 13 offerVenom" } });
  assert(legal(m.state, "D").choices.includes("acceptVenom"));
  send(m, { D: { action: "acceptVenom" } });
  assert.equal(m.state.board.interrupt, null);
  assert.equal(m.state.board.wood, 0);
  assert.equal(m.state.board.seats[1].recoverDay, null);
  verify(m.record);
});

test("秘密投票の途中で保存・再起動、本人以外には開票時まで非公開", t => {
  const m = toBallot();
  assert.equal(m.state.board.phase, "vote");
  assert.equal(m.stage, "play");
  m.submit("C", m.turn, { action: "vote A", privateComment: "この言葉は内緒" });
  const path = mkdtempSync(join(tmpdir(), "bodo-studio-"));
  t.after(() => rmSync(path, { recursive: true }));
  const file = join(path, "record");
  const key = randomBytes(32);
  checkpoint(file, key, m.record);
  assert(!readFileSync(file).includes("この言葉は内緒"));
  assert.throws(() => recover(file, randomBytes(32)));
  const resumed = verify(recover(file, key));
  assert(!resumed.waitingFor.includes("C"));
  assert.deepEqual(game.getPlayerView(resumed.state, "A").board.ballot?.revealed, {});
  send(resumed, { D: { action: "vote A" }, A: { action: "vote B" }, B: { action: "vote A" }, E: { action: "vote B" } });
  assert.equal(resumed.state.board.phase, "rescue");
  assert.equal(resumed.state.board.nominee, 4);
  assert.equal(game.getPlayerView(resumed.state, "A").board.ballot?.revealed[0], 4);
  verify(resumed.record);
  resumed.record.rounds.at(-1)!.moves.pop();
  assert.throws(() => verify(resumed.record));
});

test("ループバックの席認証、本人の視界、別席の指定拒否と二重提出", async t => {
  const m = fixture();
  const key = randomBytes(32);
  let saves = 0;
  const invites = invitations(m.table.ids);
  const server = host(m, key, (m, id) => game.getPlayerView(m.state, id), () => { saves++; }, invites);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const addr = server.address();
  assert(addr && typeof addr !== "string");
  const post = (name: string, route: string, data = {}, token = tokenFor(key, name)) => fetch(`http://127.0.0.1:${addr.port}/${route}`, {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const [code, member] = [...invites][0];
  assert.equal((await post("", "next", {}, code)).status, 403);
  const access = await (await post("", "join", {}, code)).json();
  assert.equal(access.token, tokenFor(key, member));
  assert.equal((await post("", "join", {}, code)).status, 403);
  assert.equal((await post("Z", "next")).status, 403);
  const view = await (await post("C", "next", { id: "A" })).json();
  assert.equal(view.me, 0);
  assert(!view.deck && !view.votes && !view.hands);
  const data = { turn: 1, decision: { ruleCheck: "全員で出航" } };
  const results = await Promise.all([post("C", "decision", data), post("C", "decision", data)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
  assert.equal(saves, 1);
});

test("手番が終わる直前もコーヒーを譲渡でき、本人だけがもう一度行動を選べる", () => {
  const m = fixture();
  ready(m);
  send(m, { C: { action: "advance" } });
  send(m);
  send(m, { C: { action: "water" } });
  assert.equal(m.state.board.phase, "rest");
  assert(m.waitingFor.includes("A"));
  send(m, { A: { action: "give C 19" }, C: { action: "advance" } });
  assert.equal(m.state.board.phase, "rest");
  const coffee = game.getPlayerView(m.state, "C").hand.find(c => c.kind === "coffee")!;
  send(m, { C: { action: "use " + coffee.key + " play" } });
  assert.equal(m.state.board.phase, "act");
  assert(legal(m.state, "C").choices.includes("fish"));
  assert(!legal(m.state, "A").choices.includes("fish"));
  verify(m.record);
});
