import { strict as assert } from "node:assert";
import { test } from "node:test";
import { actionsSoFar, dailyTurns, decisionAt, describeSeat, weather } from "./decisions.js";
import { colorFixture, finishedFixture, fixture, ready, send } from "./fixture.js";
import { legal } from "./game.js";
import { buildReplay } from "./replay.js";

function first() {
  const m = fixture();
  ready(m);
  assert.equal(weather(m.state.board).rain, undefined);
  send(m, { C: { action: "advance" } });
  send(m);
  return m.state;
}

test("行動値は天候と本人の装備、共有資源の上限に従う。手札の装備は未反映", () => {
  const s = first();
  const values = () => describeSeat(s, "C").actions.map(a => a.value);
  assert.deepEqual(values(), ["水 ＋2","食料 ＋1〜3","木 1＋0〜5","手札 ＋1"]);
  assert(!describeSeat(s, "D").hasTurn);
  s.gear[0] = [{kind:"flask",key:61,serial:61},{kind:"rod",key:62,serial:62},{kind:"axe",key:63,serial:63}];
  assert.deepEqual(values(), ["水 ＋4","食料 ＋2〜5","木 2＋0〜5","手札 ＋1"]);
  s.board.skies[0] = 0;
  assert.equal(values()[0], "水 ＋0");
  s.board.skies[0] = "storm";
  assert.equal(weather(s.board).rain, 2);
  s.board.water = 35;
  s.board.food = 33;
  s.deck = [];
  assert.deepEqual(values(), ["水 ＋1","食料 ＋2〜3","木 2＋0〜5","山札なし"]);
  assert(!describeSeat(s, "C").actions[3].ok);
  s.board.forced = "chop";
  assert.deepEqual(describeSeat(s, "C").actions.map(a => a.ok), [false,false,true,false]);
  assert.deepEqual(describeSeat(s, "C").bonus, [0,1,2,3,4,5]);
});

test("船あさりで引いた札は行動前の持ち物と分けて表示し、次の局面で本人の手札に加わる", () => {
  const r=buildReplay(colorFixture(true));
  const {id,card,seat}=decisionAt(r,6);
  assert.equal(card?.kind,"flask");
  assert.equal(card.hint,"水汲みが2倍");
  assert.equal(seat.cards.length,3);
  assert(!seat.cards.some(c=>c.key===card.key));
  const {views}=r.positions[r.timeline[6].position];
  assert.equal(views[id].hand.length,4);
  assert.equal(views[id].drawnKey,card.key);
  for (const other of r.ids) if(other!==id)assert.equal(views[other].drawnKey,null);
});

test("銃、弾、トタン板は組み合わせ、割り込みとマヒを考慮して表示する", () => {
  const s = first();
  const info = () => describeSeat(s, "D");
  s.hands[1] = [{kind:"gun",key:61,serial:61},{kind:"shield",key:62,serial:62}];
  assert(!info().canShoot);
  assert.deepEqual(info().cards.map(c => c.flag), ["装備","被弾時"]);
  s.hands[1].push({kind:"bullet",key:63,serial:63});
  assert(info().canShoot && !info().hasTurn);
  s.board.interrupt = { type: "shot", by: 0, target: 1 };
  assert.deepEqual(info().cards.map(c => c.usable), [false,true,false]);
  assert.deepEqual(info().other, ["takeHit"]);
  s.board.seats[1].recoverDay = 2;
  assert.deepEqual(info().cards.map(c => c.usable), [false,false,false]);
  assert(!info().canShoot);
});

test("行動一覧は各手番の時点の装備を使い、未行動の席と脱落した席を区別する",()=>{
  const r=buildReplay(colorFixture(true));
  const morning=actionsSoFar(r,1);
  assert(morning.every(row=>!row.pick && row.status==="手番待ち"));
  const afterTwo=actionsSoFar(r,6);
  assert.deepEqual(afterTwo.filter(t=>t.pick).map(t=>t.id),["YELLOW","GREEN"]);
  assert.equal(afterTwo[0].pick?.seat.safe,1);
  assert.equal(afterTwo[1].pick?.seat.safe,2);
  assert.match(afterTwo[1].status,/水筒/);
  const last=actionsSoFar(r,53);
  assert.equal(last.length,5);
  assert.equal(last.filter(t=>t.pick).length,3);
  assert.equal(last.filter(t=>t.status.includes("脱落")).length,2);
});

test("朝と手番直前、行動後を取り違えず、選択可能な使用先を全席・全局面で検算", () => {
  const r = buildReplay(finishedFixture(true));
  const days = dailyTurns(r);
  assert.deepEqual(days.map(d => d.turns.flat().length), [5,5,3]);
  assert.equal(r.timeline[days[0].start].position, 1);
  const play = decisionAt(r, days[0].turns[0][0]);
  assert.equal(play.seat.id, "C");
  assert.equal(play.outcome, "木 ＋6　いかだ ＋1");
  assert.equal(play.before.rafts, 0);
  assert.equal(play.after.rafts, 1);
  assert.throws(() => decisionAt(r, days[0].start));
  for (const { state } of r.positions) for (const id of r.ids) {
    const seat = describeSeat(state, id);
    const { choices } = legal(state, id);
    assert.deepEqual(seat.cards.map(c => [c.key,c.kind]), state.hands[seat.me].map(c => [c.key,c.kind]));
    assert.deepEqual(seat.cards.flatMap(c => c.uses.map(u => ["use",c.key,...u].join(" "))),
      choices.filter(c => c.startsWith("use ")));
    for (const a of seat.actions) assert.equal(a.ok, choices.some(c => c.split(" ")[0] === a.action));
  }
});
