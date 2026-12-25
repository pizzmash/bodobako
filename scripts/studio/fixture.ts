// テスト・試写専用の架空の卓。収録サーバーからは呼び出さない。
import { createRecord, Match, type Decision } from "./match.js";

export function fixture() {
  const cast = Object.fromEntries(["A", "B", "C", "D", "E"].map(id => [id, { name: id, profile: "テスト席" + id }]));
  const r = createRecord(cast, "fixture", "fixture", "fixture");
  r.draw = { seed: "ab".repeat(32), entrants: Object.keys(cast), epoch: 0 };
  return new Match(r);
}

export function send(m: Match, input: Record<string, Decision> = {}) {
  for (const id of m.waitingFor) m.submit(id, m.turn, input[id] ?? {}, m.turn);
}

export function ready(m: Match) {
  for (const id of m.waitingFor) m.submit(id, m.turn, { ruleCheck: "配給後に生存者分の水、食料、いかだを揃えて出航" }, 1);
}

export function toBallot(props = false) {
  const m = fixture();
  ready(m);
  send(m, { C: { action: "advance" } });
  send(m, { D: { publicSpeech: "今日は雨だね。", privateComment: "実は斧がある。", emotion: "happy", trust: { A: 70 } } });
  if (props) send(m, { C: { action: "water" }, D: { action: "use 8 equip" } });
  for (const id of ["C", "D", "B", "E", "A"]) {
    send(m, { [id]: { action: props && id === "C" ? "chop 5" : "water" } });
    send(m, { [id]: { action: "advance" } });
  }
  send(m);
  send(m, { C: { action: "advance" } });
  send(m, { C: { action: "advance" } });
  send(m, { A: { action: "advance" } });
  send(m, { A: { publicSpeech: "明日は食料を集めよう。" } });
  for (const id of ["A", "C", "D", "B", "E"]) {
    send(m, { [id]: { action: "water" } });
    send(m, { [id]: { action: "advance" } });
  }
  send(m);
  send(m, { A: { action: "advance" } });
  send(m, { C: { publicSpeech: "食料、あと二人分か。", emotion: "worried" } });
  send(m, { A: { action: "advance" } });
  send(m);
  return m;
}

// 公開前の特定の投票と取材前後を検査するため、固定入力を最後まで通す。
export function toInterview(props = false) {
  const m = toBallot(props);
  send(m, { C: { action: "vote A" }, D: { action: "vote A" }, A: { action: "vote B" },
    B: { action: "vote A" }, E: { action: "vote B" } });
  send(m);
  send(m, { A: { action: "concede" } });
  send(m);
  send(m, { C: { action: "vote B" }, D: { action: "vote C" }, B: { action: "vote C" }, E: { action: "vote C" } });
  send(m);
  send(m, { C: { action: "concede" } });
  send(m, { E: { action: "advance" } });
  send(m, { B: { action: "advance" } });
  send(m);
  for (const id of ["B","E","D"]) {
    send(m, { [id]: { action: "water" } });
    send(m, { [id]: { action: "advance" } });
  }
  send(m);
  send(m, { B: { action: "advance" } });
  send(m);
  send(m, { B: { action: "advance" } });
  send(m, { B: { action: "concede" }, E: { action: "concede" }, D: { action: "concede" } });
  return m;
}

export function finishedFixture(props = false) {
  const m = toInterview(props);
  for (const id of m.waitingFor) m.submit(id, m.turn, { review:
    [id + "の振り返り", "C", "B", "試写", "食料不足", "次回"] }, m.turn);
  send(m, { D: { publicSpeech: "あのときは驚いたよ。" } });
  send(m);
  return m.record;
}

// 色駒の試写にもテスト卓の提出内容をそのまま使い、新しいIDでゲーム側に再度適用する。
export function colorFixture(search = false) {
  const source = finishedFixture(true);
  const map = { A: "RED", B: "BLUE", C: "YELLOW", D: "GREEN", E: "PURPLE" } as Record<string,string>;
  const cast = Object.fromEntries(Object.values(map).map(id => [id, { name: id, profile: "試験用" }]));
  const m = new Match({ ...source, cast, draw: { ...source.draw, entrants: Object.values(map) }, rounds: [] });
  for (const round of source.rounds) for (const { id, at, ...d } of round.replies) {
    if (search && id === "D" && m.state.board.day === 1 && d.action === "water") d.action = "search";
    if (d.action) d.action = d.action.split(" ").map(x => map[x] ?? x).join(" ");
    if (d.trust) d.trust = Object.fromEntries(Object.entries(d.trust).map(([k,v])=>[map[k],v]));
    m.submit(map[id],m.turn,d,at);
  }
  return m.record;
}
