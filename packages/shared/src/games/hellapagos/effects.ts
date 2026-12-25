import { supplies, type HellapagosKind } from "./cards.js";
import { actionNames, supplyNames, unserved } from "./common.js";
import { resolveSnake } from "./actions.js";
import { add, consume, equipped, keyOf, note, paralyze, phase, receive, remove } from "./state.js";
import { dusk } from "./survival.js";
import type { HellapagosMove, HellapagosState } from "./types.js";

type Use = Extract<HellapagosMove, { type: "use" }>;

function supply(s: HellapagosState, i: number, kind: HellapagosKind, m: Use) {
  const b = s.board;
  const { resource, amount, unsafe } = supplies[kind]!;
  if (m.mode === "reserve" || m.mode === "cancel") {
    if (m.mode === "reserve") s.reservations[i].push(m.key);
    else s.reservations[i] = s.reservations[i].filter((k) => k !== m.key);
    return;
  }
  consume(s, i, m.key);
  if (kind === "mill") add(b, i, "food", -2);
  if (m.mode === "safeShare" || m.mode === "safeSave") consume(s, i, keyOf(s, i, "matches"));
  for (const target of m.targets) {
    b.secured[resource].push(target);
    note(b, target, (b.voyage ? "航海用の" : "今日の") + supplyNames[resource] + "を確保");
    if (unsafe && m.mode === "save") paralyze(s, target);
  }
  const individual = b.need === resource && (b.phase === "individual" || b.phase === "confirm");
  if (amount > m.targets.length && (!individual || !unserved(b, resource).length)) {
    add(b, i, resource, amount - m.targets.length);
  }
}

export function playCard(s: HellapagosState, i: number, m: Use, random = Math.random) {
  const b = s.board;
  const {
    key,
    mode,
    targets: [target],
  } = m;
  const { kind } = s.hands[i].find((c) => c.key === key)!;
  if (supplies[kind]) return supply(s, i, kind, m);
  if (mode === "equip") return consume(s, i, key, true);
  if (mode === "offerVenom" && b.interrupt?.type === "snake") {
    b.interrupt.offeredBy = i;
    note(b, i, "解毒剤を差し出した");
    return;
  }
  if (mode === "shoot") {
    if (kind === "gun") consume(s, i, key, true);
    else if (!equipped(s, i, "gun")) consume(s, i, keyOf(s, i, "gun"), true);
    consume(s, i, kind === "bullet" ? key : keyOf(s, i, "bullet"));
    b.interrupt = { type: "shot", by: i, target };
    b.step++;
    note(b, target, "銃で狙われた！");
    return;
  }
  consume(s, i, key);
  switch (kind) {
    case "plank":
      b.rafts++;
      note(b, i, "いかだ1枚完成！");
      break;
    case "shield":
      b.interrupt = null;
      b.step++;
      note(b, i, "射撃を防いだ");
      break;
    case "venom":
      resolveSnake(s, true);
      break;
    case "basket":
      b.water = b.food = 0;
      b.seats.forEach((seat, n) => {
        if (
          seat.death?.day === b.day &&
          (seat.death.reason === "水不足" || seat.death.reason === "食料不足")
        ) {
          seat.death = null;
          note(b, n, "配給を受けて生還");
        }
      });
      dusk(s);
      break;
    case "bbq":
      add(b, i, "food", b.seats.filter((p) => p.death?.day === b.day).length * 2);
      break;
    case "coffee":
      if (b.phase === "rest") phase(b, "act");
      else b.extra = true;
      break;
    case "pendulum":
      b.forced = m.action!;
      note(b, i, "次の行動を「" + actionNames[m.action!] + "」に指定");
      break;
    case "pills":
      for (const n of m.targets) {
        const hand = s.hands[n];
        receive(s, i, remove(s, n, hand[Math.floor(random() * hand.length)].key));
        note(b, n, "睡眠薬で手札を1枚奪われた");
      }
      break;
    case "scope":
      s.peeks[i].push({ id: key, source: kind, target, cards: s.hands[target].map((c) => c.kind) });
      break;
    case "barometer":
      s.peeks[i].push({ id: key, source: kind, weather: s.weather.slice(0, 2) });
      break;
    case "light":
      s.peeks[i].push({ id: key, source: kind, cards: s.deck.slice(0, 3).map((c) => c.kind) });
      break;
    case "shell":
      b.immune = b.leader = i;
      break;
    case "clock":
      b.tomorrow = target;
      note(b, target, "明日のリーダーに指定された");
      break;
    case "doll":
      b.seats[target].death = null;
      b.seats[target].recoverDay = null;
      note(b, target, "元の席に復活！");
      break;
  }
}

export function transfer(s: HellapagosState, from: number, to: number, keys: number[]) {
  for (const key of keys) receive(s, to, remove(s, from, key));
  note(s.board, from, to + 1 + "番の席へ手札を" + keys.length + "枚渡した");
}
