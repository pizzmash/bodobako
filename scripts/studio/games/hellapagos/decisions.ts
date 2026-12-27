import { hellapagosCards, type HellapagosKind as Kind } from "../../../../packages/shared/src/games/hellapagos/cards.js";
import { actionNames, pending, weatherName } from "../../../../packages/shared/src/games/hellapagos/common.js";
import type { HellapagosAction as Action, HellapagosBoard, HellapagosMode as Mode } from "../../../../packages/shared/src/games/hellapagos/types.js";
import { game, legal, type State } from "./game.js";
import type { Replay } from "./replay.js";

// 省スペースの表示名だけを用意する。正式な名前、効果文と可否は shared の情報を使う。
const short: Partial<Record<Kind, string>> = {
  bottle: "水ボトル", coconut: "ココナッツ", sandwich: "サンド", sardines: "イワシ缶",
  venom: "解毒剤", basket: "バスケット", bbq: "人肉BBQ", pendulum: "振り子", key: "車の鍵",
  brush: "掃除ブラシ", game: "ボードゲーム", pants: "ボロパンツ", ticket: "当選券",
};
export const cardName = (k: Kind) => short[k] ?? hellapagosCards[k].name;

export const modeNames: Record<Mode, string> = {
  play: "使う", equip: "装備", share: "共有", save: "救済", safeShare: "安全に共有",
  safeSave: "安全に救済", reserve: "出航用に予約", cancel: "予約を解除", shoot: "撃つ",
  offerVenom: "解毒を提案", treat: "解毒", block: "防ぐ",
};

const timing: Partial<Record<Kind, string>> = {
  bullet: "銃が必要", shield: "被弾時", venom: "毒ヘビ時", basket: "配給不足時",
  doll: "朝に復活", bbq: "死者が出た日末", coffee: "自分の手番", pendulum: "他人の手番",
  dirty: "救済時など", rotten: "救済時など", matches: "飲食と併用", mill: "食料2が必要",
};

export function phaseLabel(b: HellapagosBoard) {
  if (b.interrupt) return b.interrupt.type === "shot" ? "射撃" : "毒ヘビ";
  return { dawn: "朝", act: "行動", rest: "行動後", camp: "配給前", discuss: "不足",
    individual: "個別確保", confirm: "最終確認", vote: "秘密投票", crystal: "水晶玉の票",
    tie: "同票の裁定", rescue: "救済", dusk: "出航判定", finished: "決着" }[b.phase];
}

export function weather(b: HellapagosBoard) {
  const sky = b.skies[b.day - 1];
  const rain = sky === "storm" ? 2 : sky;
  return { sky, rain, name: sky === undefined ? "天候未確定" : weatherName(sky) };
}

export const actionOrder: Action[] = ["water", "fish", "chop", "search"];

function amount(lo: number, hi = lo) {
  return "＋" + lo + (lo === hi ? "" : "〜" + hi);
}

// この一瞬の選択肢。後で引くカードや将来の天候を使った見積もりはしない。
export function describeSeat(s: State, id: string) {
  const v = game.getPlayerView(s, id);
  const { board: b, me, hand, remaining } = v;
  if (me < 0) throw Error("着席していません " + id);
  const { choices, transfers } = legal(s, id);
  const gear = v.equipment[me];
  const { rain } = weather(b);
  const limit = (n: number) => Math.min(36 - b.food, n);
  const rod = gear.includes("rod"), flask = gear.includes("flask");
  const safe = gear.includes("axe") ? 2 : 1;
  const bonus = choices.filter(x => x.startsWith("chop ")).map(x => Number(x.slice(5)));
  const labels = {
    water: rain === undefined ? "雨量次第" : "水 " + amount(Math.min(36 - b.water, rain * (flask ? 2 : 1))),
    fish: "食料 " + amount(limit(rod ? 2 : 1), limit(rod ? 5 : 3)),
    chop: "木 " + safe + "＋0〜5",
    search: remaining ? "手札 ＋1" : "山札なし",
  };
  const actions = actionOrder.map(action => ({
    action, name: actionNames[action], value: labels[action],
    ok: action === "chop" ? bonus.length > 0 : choices.includes(action),
  }));
  const seat = b.seats[me];
  const hasTurn = actions.some(a => a.ok);
  const order = b.turns.indexOf(me);
  const status = seat.death ? seat.death.reason + "で脱落" : b.outcome ? b.outcome.escaped.includes(me) ? "勝利" : "敗北" :
    seat.recoverDay ? "マヒ中" : b.interrupt?.target === me ? "対応中" :
    hasTurn ? "手番" : b.phase === "act" || b.phase === "rest" ? order > 0 ? "手番待ち" : "行動済み" :
    pending(b).includes(me) ? phaseLabel(b) : "待機";
  const cards = hand.map(({ key, kind }) => {
    const uses = choices.filter(x => x.startsWith("use " + key + " ")).map(x => x.split(" ").slice(2));
    const modes = [...new Set(uses.map(([mode]) => mode as Mode))];
    const usable = modes.length > 0;
    const hint = hellapagosCards[kind].hint;
    const flag = modes.includes("shoot") ? "射撃可" : usable ? modeNames[modes[0]] :
      b.outcome ? "終了" : hint === "効果なし" ? "効果なし" :
      seat.recoverDay ? "マヒ中" : b.interrupt ? "割込不可" : timing[kind] ?? "使用不可";
    return { key, kind, name: cardName(kind), hint, flag, usable, uses, modes,
      reserved: v.reservations.includes(key), drawn: v.drawnKey === key };
  });
  return { id, me, status, order, hasTurn, cards, gear, actions, bonus, transfers,
    other: choices.filter(c => !c.startsWith("use ") && !actionOrder.some(a => c.split(" ")[0] === a)),
    canShoot: cards.some(c => c.modes.includes("shoot")), remaining, safe, rod, flask };
}

export type SeatInfo = ReturnType<typeof describeSeat>;

const cache = new WeakMap<State, Map<string, SeatInfo>>();
// 収録後の局面は不変。同じ局面の全フレームで手番の判定を共有する。
export function atSeat(replay: Replay, position: number, id: string) {
  const s = replay.positions[position].state;
  if (!cache.has(s)) cache.set(s, new Map());
  const seats = cache.get(s)!;
  if (!seats.has(id)) seats.set(id, describeSeat(s, id));
  return seats.get(id)!;
}

// 送信時の局面と、確定後に得たものを分けて取り出す。手番は他席の操作と同時に確定しない。
export function decisionAt(r: Replay, event: number) {
  const e = r.timeline[event];
  if (!e?.id || e.move?.type !== "act") throw Error("行動が確定したイベントを指定してください " + event);
  const { position, id, move } = e;
  const before = r.positions[position - 1].state.board;
  const after = r.positions[position].state.board;
  const seat = atSeat(r, position - 1, id);
  const result = after.actionResult;
  const { action, extra } = move;
  if (!seat.actions.find(a => a.action === action)?.ok || (action === "chop" && !seat.bonus.includes(extra)) ||
      !result || result.actor !== seat.me || result.action !== action)
    throw Error("確定手・結果と手番が一致しません " + event);
  const card = action === "search" ? atSeat(r, position, id).cards.find(c => c.drawn) : undefined;
  if (action === "search" && !card) throw Error("入手した札がありません " + event);
  const snake = after.interrupt?.type === "snake";
  const outcome = action === "search" ? card!.name + " を引く" :
    snake ? "黒玉！　毒ヘビ" : action === "chop" ? "木 " + amount(result.gain) + (result.built ? "　いかだ " + amount(result.built) : "") :
    (action === "water" ? "水 " : "食料 ") + amount(result.gain);
  return { event, day: before.day, id, before, after, seat, result, action, extra, card, snake, outcome };
}

// 各朝に席がありながら手番が回らなかった人も、日別の一覧に残す。
export function dailyTurns(replay: Replay) {
  const days = new Map<number, { day: number; dawn: number; start: number; end: number; turns: number[][] }>();
  for (const [event, e] of replay.timeline.entries()) {
    const { board: b } = replay.positions[e.position].state;
    if (!days.has(b.day)) days.set(b.day, { day: b.day, dawn: event, start: event, end: event, turns: replay.ids.map(() => []) });
    const day = days.get(b.day)!;
    if (e.move?.type === "advance" && replay.positions[e.position - 1].state.board.phase === "dawn") day.start = event;
    if (e.move?.type === "act") day.turns[decisionAt(replay, event).seat.me].push(event);
    if (e.move || !event) day.end = event;
  }
  return [...days.values()];
}

// 日内の比較で、全員の装備を日末の状態にそろえてしまわない。
// それぞれが実際に選んだ瞬間で比較し、その時点より後の行動は含めない。
export function actionsSoFar(r: Replay, event: number) {
  const current = r.positions[r.timeline[event].position].state.board;
  const rows: { id:string; pick?:ReturnType<typeof decisionAt>; status:string }[] = [];
  let first = event;
  for (let i = event; i >= 0; --i) {
    const e = r.timeline[i];
    const b = r.positions[e.position].state.board;
    if (b.day !== current.day || b.skies.length < b.day) break;
    first = i;
    if (e.move?.type !== "act") continue;
    const pick = decisionAt(r, i);
    rows.unshift({ id:pick.id, pick, status:pick.outcome });
  }
  const morning = r.positions[r.timeline[first].position].state.board;
  for (const [i,id] of r.ids.entries()) {
    if (rows.some(row => row.id === id)) continue;
    const p = current.seats[i];
    const status = p.death ? p.death.reason + "で脱落" : morning.seats[i].recoverDay || p.recoverDay ?
      "マヒで休み" : current.turns.includes(i) ? "手番待ち" : "行動なし";
    rows.push({ id, status });
  }
  return rows;
}
