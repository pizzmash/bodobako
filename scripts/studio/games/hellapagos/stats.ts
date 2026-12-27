import { hellapagosCards } from "../../../../packages/shared/src/games/hellapagos/cards.js";
import type { Replay } from "./replay.js";

/** 集計対象は確定した手と共有ログだけ。譲渡と直接救済、共有在庫と個人確保を区別する。 */
export function summarize(replay: Replay) {
  const { ids, positions, timeline } = replay;
  const totals = Object.fromEntries(ids.map(id => [id, {
    fish: 0, fishCaught: 0, water: 0, chop: 0, search: 0, waterAdded: 0, foodAdded: 0, woodAdded: 0,
    raftsBuilt: 0, directWater: 0, directFood: 0, cardsUsed: 0, given: 0,
  }]));
  const aid: { event: number; day: number; from: string; to: string; means: string }[] = [];
  const ballots: { event: number; round: number; day: number; resource: string; from: string; to: string; votes: number }[] = [];
  const changes: { event: number; day: number; id: string; reason: string }[] = [];
  const trust: { event: number; day: number; from: string; to: string; level: number }[] = [];
  const inventory: { event: number; day: number; water: number; food: number; wood: number; rafts: number }[] = [];
  for (const [event, e] of timeline.entries()) {
    const { board: b } = positions[e.position].state;
    const id = e.id!;
    for (const [to, level] of Object.entries(e.reply?.trust ?? {}))
      trust.push({ event, day: b.day, from: id, to, level });
    const m = e.move;
    if (!m) continue;
    const before = positions[e.position - 1].state;
    const i = ids.indexOf(id);
    const note = (from: number, to: number, means: string) => {
      if (from !== to) aid.push({ event, day: b.day, from: ids[from], to: ids[to], means });
    };
    if (m.type === "act") {
      totals[id][m.action]++;
      // 手札から配った食料は釣果には入れない。
      if (m.action === "fish" && b.actionResult?.action === "fish")
        totals[id].fishCaught += b.actionResult.gain;
    }
    if (m.type === "give") {
      totals[id].given += m.keys.length;
      note(i, m.target, "譲渡 " + m.keys.length + "枚");
    }
    if (m.type === "accept") {
      const t = before.trades.find(t => t.id === m.id)!;
      note(t.from, i, "交換 " + t.keys.length + "枚");
      note(i, t.from, "交換 " + m.keys.length + "枚");
    }
    if (m.type === "acceptVenom" && before.board.interrupt?.type === "snake")
      note(before.board.interrupt.offeredBy!, i, "解毒剤");
    if (m.type === "use") {
      const card = before.hands[i].find(c => c.key === m.key)!;
      if (m.mode === "save" || m.mode === "safeSave") for (const t of m.targets) {
        note(i, t, hellapagosCards[card.kind].name);
        if (before.board.need === "water") totals[id].directWater++;
        if (before.board.need === "food") totals[id].directFood++;
      }
    }
    for (const [j, p] of b.seats.entries()) {
      const prev = before.board.seats[j];
      if (p.death && !prev.death) changes.push({ event, day: p.death.day, id: p.id, reason: p.death.reason });
      if (!p.death && prev.death) {
        changes.push({ event, day: b.day, id: p.id, reason: "復活" });
        note(i, j, "復活");
      }
    }
    for (const [from, target] of Object.entries(b.ballot?.revealed ?? {})) {
      const existing = before.board.ballot?.revealed[+from];
      if (b.round === before.board.round && existing !== undefined) continue;
      ballots.push({ event, round: b.round, day: b.day, resource: b.need ?? "",
        from: ids[+from], to: ids[target], votes: +from === b.ballot?.double ? 2 : 1 });
    }
    const seq = before.board.log[0]?.seq ?? 0;
    for (const entry of b.log.filter(e => e.seq > seq)) {
      const stats = totals[entry.playerId];
      if (entry.played) stats.cardsUsed++;
      const gain = entry.message.match(/^(水|食料|木材) ＋(\d+)/);
      if (gain) {
        const key = gain[1] === "水" ? "waterAdded" : gain[1] === "食料" ? "foodAdded" : "woodAdded";
        stats[key] += Number(gain[2]);
      }
      const built = entry.message.match(/いかだ\s*(\d+)枚完成/);
      if (built) stats.raftsBuilt += Number(built[1]);
    }
    inventory.push({ event, day: b.day, water: b.water, food: b.food, wood: b.wood, rafts: b.rafts });
  }
  return { result: replay.result, totals, aid, ballots, changes, trust, inventory };
}
