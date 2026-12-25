import type { GameRuntime } from "../../types/game.js";
import { hellapagosCards, hellapagosKinds, type HellapagosKind, type Resource } from "./cards.js";
import { living, supplyNames } from "./common.js";
import type {
  HellapagosBoard,
  HellapagosPhase,
  HellapagosSeat,
  HellapagosState,
  HellapagosWeather,
} from "./types.js";

export function shuffle<T>(items: T[], random = Math.random) {
  for (let n = items.length; n > 1; n--) {
    const i = Math.floor(random() * n);
    [items[i], items[n - 1]] = [items[n - 1], items[i]];
  }
  return items;
}

export function createInitialState(ids: string[], _hostId?: string, runtime?: GameRuntime): HellapagosState {
  const random = runtime?.random ?? Math.random;
  const count = ids.length;
  if (count < 3 || count > 12 || new Set(ids).size !== count)
    throw new Error("ヘルパゴスは3〜12人で遊べます");
  const cards = hellapagosKinds.flatMap((kind) =>
    Array<HellapagosKind>(hellapagosCards[kind].count).fill(kind),
  );
  const deck = shuffle(
    cards.map((kind, serial) => ({ kind, serial, key: 0 })),
    random,
  );
  const weather = shuffle<HellapagosWeather>([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3], random);
  let nextKey = 1;
  const hands = ids.map(() => deck.splice(0, count < 9 ? 4 : 3).map((c) => ({ ...c, key: nextKey++ })));
  return {
    board: {
      match: runtime ? "replay-" + runtime.now() : crypto.randomUUID(),
      step: 1,
      day: 1,
      phase: "dawn",
      seats: ids.map((id) => ({ id, death: null, recoverDay: null })),
      leader: Math.floor(random() * count),
      tomorrow: null,
      immune: null,
      skies: [],
      water: count * 2,
      food: [5, 7, 8, 10, 12, 13, 15, 16, 18, 20][count - 3],
      wood: 0,
      rafts: 0,
      turns: [],
      actionResult: null,
      extra: false,
      forced: null,
      interrupt: null,
      voyage: false,
      need: null,
      secured: { water: [], food: [] },
      conceded: [],
      round: 0,
      ballot: null,
      nominee: null,
      asked: false,
      outcome: null,
      log: [],
    },
    weather: [...weather.slice(0, 6), ...shuffle<HellapagosWeather>([...weather.slice(6), "storm"], random)],
    deck,
    discard: [],
    hands,
    gear: ids.map(() => []),
    reservations: ids.map(() => []),
    trades: [],
    peeks: ids.map(() => []),
    votes: {},
    nextKey,
    drawnKey: null,
  };
}

export function phase(b: HellapagosBoard, value: HellapagosPhase) {
  b.phase = value;
  b.step++;
}
export function note(b: HellapagosBoard, i: number, message: string, played?: HellapagosKind) {
  const seq = (b.log[0]?.seq ?? 0) + 1;
  b.log.unshift({ playerId: b.seats[i].id, message, played, tag: b.day + "日目", tagColor: "#097a78", seq });
  b.log.length = Math.min(b.log.length, 30);
}

export function equipped(s: HellapagosState, i: number, kind: HellapagosKind) {
  return s.gear[i].some((card) => card.kind === kind);
}
export function remove(s: HellapagosState, i: number, key: number) {
  const [card] = s.hands[i].splice(
    s.hands[i].findIndex((c) => c.key === key),
    1,
  );
  s.reservations[i] = s.reservations[i].filter((k) => k !== key);
  s.trades = s.trades.filter((t) => !t.keys.includes(key));
  return card;
}
export function receive(s: HellapagosState, i: number, card: HellapagosState["deck"][number]) {
  s.hands[i].push({ ...card, key: s.nextKey++ });
  s.board.conceded = s.board.conceded.filter((x) => x !== i);
}
export function consume(s: HellapagosState, i: number, key: number, equip = false) {
  const card = remove(s, i, key);
  (equip ? s.gear[i] : s.discard).push(card);
  note(s.board, i, hellapagosCards[card.kind].name + (equip ? "を装備" : "を使用"), card.kind);
}
export function keyOf(s: HellapagosState, i: number, kind: HellapagosKind) {
  return s.hands[i].find((c) => c.kind === kind)!.key;
}

export function add(b: HellapagosBoard, i: number, resource: Resource, amount: number) {
  const gain = Math.min(amount, 36 - b[resource]);
  b[resource] += gain;
  note(b, i, supplyNames[resource] + (gain < 0 ? " " : " ＋") + gain + (gain < amount ? "（上限36）" : ""));
  return gain;
}
export function wood(b: HellapagosBoard, i: number, amount: number) {
  b.wood += amount;
  const built = Math.min(Math.floor(b.wood / 6), 12 - b.rafts);
  b.rafts += built;
  b.wood %= 6;
  note(b, i, "木材 ＋" + amount + (built ? "・いかだ " + built + "枚完成！" : ""));
  return built;
}
export function paralyze(s: HellapagosState, i: number) {
  const b = s.board;
  b.seats[i].recoverDay ??= b.day + 1;
  s.trades = s.trades.filter((t) => t.from !== i && t.to !== i);
  note(b, i, b.seats[i].recoverDay + "日目の行動終了までマヒ");
}

// 時計回りが左隣。リーダーは逆方向。脱落後の隣人を探す。
export function neighbor(b: HellapagosBoard, i: number, direction = -1) {
  const n = b.seats.length;
  for (let step = 1; step <= n; step++) {
    const next = (i + direction * step + n) % n;
    if (!b.seats[next].death) return next;
  }
  return i;
}

export function eliminate(
  s: HellapagosState,
  seats: number[],
  reason: NonNullable<HellapagosSeat["death"]>["reason"],
  shooter?: number,
  random = Math.random,
) {
  const b = s.board;
  // 一斉脱落では全員を確定してから分配する。
  for (const i of seats) {
    b.seats[i].death = { reason, day: b.day };
    note(b, i, reason + "で脱落");
  }
  const survivors = living(b);
  if (seats.includes(b.leader) && survivors.length) {
    b.leader = neighbor(b, b.leader);
    note(b, b.leader, "リーダーを引き継いだ");
  }
  for (const i of seats) {
    s.trades = s.trades.filter((t) => t.from !== i && t.to !== i);
    s.peeks[i] = [];
    s.reservations[i] = [];
    for (const card of s.gear[i].splice(0)) {
      (card.kind === "gun" ? s.hands[i] : s.discard).push(card);
    }
    const cards = s.hands[i].splice(0);
    if (!survivors.length) s.discard.push(...cards);
    else if (shooter !== undefined) cards.forEach((c) => receive(s, shooter, c));
    else {
      const sides = [neighbor(b, i, 1), neighbor(b, i)];
      shuffle(cards, random).forEach((c, n) => receive(s, sides[n % 2], c));
    }
  }
}
