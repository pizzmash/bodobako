import { pieces, piecePalette } from "../../core/film/cast.js";
import { createRecord, Match } from "./match.js";

export function sample() {
  const cast = Object.fromEntries(pieces.map(id => [id, { name: piecePalette[id].ja, profile: "テスト" }]));
  const record = createRecord(cast, "test", "test", "test");
  record.draw = { ...record.draw, seed: "ab".repeat(32), epoch: 100 };
  return new Match(record);
}

export function speak(m: Match) {
  for (const id of m.waitingFor) m.submit(id, m.turn, { publicSpeech: "テスト", privateComment: "本人専用" + id });
}

// 回帰試験に限り、全情報を使って３つの終局・配り直し・最後の一手を通る。
export function finish(reason: "爆発" | "時間切れ" | "完全解除") {
  const m = sample();
  while (!m.state.board.outcome) {
    if (m.stage !== "choose") { speak(m); continue; }
    const b = m.state.board;
    const options = m.state.seats.filter(s => s.id !== b.cutterId).flatMap(s => s.wires.flatMap((w, i) =>
      w.cut ? [] : [{ targetId: s.id, position: i + 1, wire: w.kind }]));
    const prefer = reason === "完全解除" ? "defuse" : reason === "爆発" ? "boom" : "silent";
    const { targetId, position } = options.find(o => o.wire === prefer) ?? options.find(o => o.wire !== "boom")!;
    m.submit(b.cutterId!, m.turn, { targetId, position, publicSpeech: "切るよ。" });
  }
  for (const id of m.waitingFor) m.submit(id, m.turn, { review: [id + "取材", "あの一手", "実は"] });
  for (let i = 0; i < 2; i++)
    for (const id of m.waitingFor) m.submit(id, m.turn, { publicSpeech: "お疲れさま。" });
  return m.record;
}
