import { active, getHellapagosView, pending } from "./common.js";
import { hellapagosOptions } from "./options.js";
import { actions, modes, type HellapagosMove, type HellapagosState } from "./types.js";

function index(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function distinct(values: unknown, min: number, max: number) {
  return (
    Array.isArray(values) &&
    values.length >= min &&
    values.length <= max &&
    values.every(index) &&
    new Set(values).size === values.length
  );
}

export function parseMove(raw: unknown): HellapagosMove | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as HellapagosMove;
  if (typeof m.match !== "string" || !index(m.step)) return null;
  switch (m.type) {
    case "advance":
    case "concede":
    case "help":
    case "takeHit":
    case "acceptVenom":
      return m;
    case "act":
      return actions.includes(m.action) && index(m.extra) && m.extra <= (m.action === "chop" ? 5 : 0)
        ? m
        : null;
    case "decide":
    case "vote":
      return index(m.target) ? m : null;
    case "use":
      return index(m.key) &&
        modes.includes(m.mode) &&
        distinct(m.targets, 0, 3) &&
        (m.action === undefined || actions.includes(m.action))
        ? m
        : null;
    case "give":
    case "trade":
      return index(m.target) &&
        distinct(m.keys, 1, 54) &&
        (m.type === "give" || (index(m.requested) && m.requested > 0))
        ? m
        : null;
    case "accept":
      return index(m.id) && distinct(m.keys, 1, 54) ? m : null;
    case "dismiss":
    case "closePeek":
      return index(m.id) ? m : null;
    default:
      return null;
  }
}

export function validateMove(s: HellapagosState, m: HellapagosMove, player: string) {
  const b = s.board;
  if (!parseMove(m) || b.outcome || m.match !== b.match || m.step !== b.step) return false;
  const v = getHellapagosView(s, player);
  const i = v.me;
  if (i < 0 || b.seats[i].death) return false;
  if (m.type === "closePeek") return v.peeks.some((p) => p.id === m.id);
  if (m.type === "use") {
    const card = v.hand.find((c) => c.key === m.key);
    if (!card || (card.kind === "pendulum") !== !!m.action || (m.action === "search" && !v.remaining))
      return false;
    if (!active(b, i) && m.mode === "save" && !m.targets.includes(i)) return false;
    return hellapagosOptions(v, card).some(
      (o) =>
        o.mode === m.mode &&
        m.targets.length >= o.min &&
        m.targets.length <= o.count &&
        m.targets.every((t) => o.targets.includes(t)),
    );
  }
  if (b.interrupt) {
    return (
      b.interrupt.target === i &&
      (m.type === "takeHit" ||
        (m.type === "acceptVenom" && b.interrupt.type === "snake" && b.interrupt.offeredBy !== null))
    );
  }
  if (m.type === "give" || m.type === "trade" || m.type === "accept") {
    if (!active(b, i) || !m.keys.every((key) => v.hand.some((c) => c.key === key))) return false;
  }
  switch (m.type) {
    case "give":
    case "trade":
      return (
        m.target !== i &&
        !!b.seats[m.target] &&
        !b.seats[m.target].death &&
        (m.type === "give" ||
          (active(b, m.target) &&
            v.counts[m.target] >= m.requested &&
            !v.trades.some((t) => t.from === i && t.to === m.target)))
      );
    case "accept":
      return v.trades.some(
        (t) => t.to === i && t.id === m.id && active(b, t.from) && t.requested === m.keys.length,
      );
    case "dismiss":
      return v.trades.some((t) => t.id === m.id);
    case "takeHit":
    case "acceptVenom":
      return false;
  }
  if (!pending(b).includes(i)) return false;
  switch (m.type) {
    case "act":
      return (
        b.phase === "act" &&
        (!b.forced || b.forced === m.action) &&
        (m.action !== "search" || v.remaining > 0)
      );
    case "advance":
      return ["dawn", "rest", "camp", "discuss", "individual", "dusk"].includes(b.phase);
    case "concede":
      return b.phase === "rescue" || b.phase === "confirm";
    case "help":
      return b.phase === "rescue" && !b.asked;
    case "vote":
      return (
        (b.phase === "vote" || b.phase === "crystal") &&
        i !== m.target &&
        b.ballot!.candidates.includes(m.target)
      );
    case "decide":
      return b.phase === "tie" && b.ballot!.tied.includes(m.target);
  }
}
