import { strict as assert } from "node:assert";
import { choices, needed } from "./game.js";
import { createRecord, Match, questions, type Decision } from "./match.js";

export const ids = ["RED", "BLUE", "YELLOW", "GREEN", "PURPLE"];
const cast = Object.fromEntries(ids.map((id, i) => [id, { name: "赤青黄緑紫"[i], profile: "mock" }]));

export function sample(seed = 0) {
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
