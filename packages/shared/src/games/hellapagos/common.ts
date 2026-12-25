import type {
  HellapagosBoard,
  HellapagosNeed,
  HellapagosState,
  HellapagosView,
  HellapagosWeather,
} from "./types.js";
import { supplies } from "./cards.js";

export const actionNames = { fish: "釣り", water: "水汲み", chop: "伐採", search: "船あさり" };
export const supplyNames = { water: "水", food: "食料", rafts: "いかだ" };
export function weatherName(sky: HellapagosWeather) {
  return sky === "storm" ? "嵐" : ["晴天", "小雨", "雨", "大雨"][sky];
}

export function living(b: HellapagosBoard) {
  return b.seats.flatMap((s, i) => (s.death ? [] : [i]));
}
export function active(b: HellapagosBoard, i: number) {
  return !!b.seats[i] && !b.seats[i].death && b.seats[i].recoverDay === null;
}
export function storm(b: HellapagosBoard) {
  return b.skies.at(-1) === "storm";
}
export function unserved(b: HellapagosBoard, need: HellapagosNeed) {
  return living(b).filter((i) => need === "rafts" || !b.secured[need].includes(i));
}
export function shortage(b: HellapagosBoard, need: HellapagosNeed) {
  return Math.max(0, unserved(b, need).length - b[need]);
}
export function candidates(b: HellapagosBoard) {
  return b.need ? unserved(b, b.need).filter((i) => b.immune !== i) : [];
}
export function pending(b: HellapagosBoard): number[] {
  if (b.interrupt) return [b.interrupt.target];
  switch (b.phase) {
    case "act":
    case "rest":
      return [b.turns[0]];
    case "rescue":
      return [b.nominee!];
    case "vote":
      return b.ballot!.voters.filter((i) => i !== b.ballot!.crystal && !b.ballot!.submitted.includes(i));
    case "crystal":
      return [b.ballot!.crystal!];
    case "confirm":
      return unserved(b, b.need!).filter((i) => !b.conceded.includes(i));
    case "finished":
      return [];
    default:
      return [b.leader];
  }
}

export function getHellapagosView(s: HellapagosState, playerId: string): HellapagosView {
  const me = s.board.seats.findIndex((p) => p.id === playerId);
  const reserved = { water: 0, food: 0 };
  for (const [i, hand] of s.hands.entries()) {
    for (const card of hand) {
      if (!s.reservations[i].includes(card.key)) continue;
      const { resource, amount } = supplies[card.kind]!;
      reserved[resource] += amount;
    }
  }
  return {
    board: s.board,
    me,
    reserved,
    remaining: s.deck.length,
    discarded: s.discard.length,
    equipment: s.gear.map((cards) => cards.map((c) => c.kind)),
    counts: s.hands.map((hand) => hand.length),
    // 通し番号は渡さない。移動のたびに新しい手札キーを発行する。
    hand: (s.hands[me] ?? []).map(({ key, kind }) => ({ key, kind })),
    reservations: s.reservations[me] ?? [],
    trades: s.trades
      .filter((t) => t.from === me || t.to === me)
      .map(({ keys, ...t }) => ({ ...t, offered: keys.length, ...(t.from === me ? { keys } : {}) })),
    peeks: s.peeks[me] ?? [],
    myVote: s.votes[me] ?? null,
    drawnKey: s.hands[me]?.some((c) => c.key === s.drawnKey) ? s.drawnKey : null,
  };
}
