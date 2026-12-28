import { draw, ready, settleBlue, stop } from "./brew.js";
import { startColor, startDice } from "./effects.js";
import { compareSamples, openFortune, startRats } from "./fortune.js";
import { end, ordered, redPlan, result } from "./public.js";
import { gems, log, points } from "./resources.js";
import { startBag, supply } from "./table.js";
import { processTasks } from "./tasks.js";
import type { PrivateSeat, Random, Seat, State } from "./types.js";

export function newSeat(id: string, index: number): Seat {
  return {
    id,
    index,
    score: 0,
    rubies: 1,
    drop: 0,
    tube: 0,
    bottle: true,
    red: [],
    pot: [],
    held: null,
    bagSize: startBag.length,
    checking: 0,
    startScore: 0,
    origin: 0,
    tails: 0,
    white: 0,
    limit: 7,
    draws: 0,
    landed: 0,
    double: false,
    shield: 0,
    protected: false,
    stopped: null,
    extraSafe: false,
    retry: null,
    provisionalPoints: 0,
    provisionalRubies: 0,
    fortuneRoll: null,
    dicePos: 0,
    rolls: [],
    markRubies: null,
    rights: null,
    shoppingDone: false,
    order: [],
    d: 0,
    e: 0,
    f: 0,
    active: false,
    committed: false,
  };
}
export function newHidden(): PrivateSeat {
  return {
    decision: 1,
    bag: [...startBag],
    candidates: [],
    submitted: null,
    step: null,
    canReturn: false,
    freeReturn: false,
    wasShielded: false,
    owesBlueRuby: false,
    checkpoint: null,
  };
}
export function initialStock(n: number) {
  // 未使用の白と第6回用の白は市場から除いておく。
  return { ...supply, 白1: 0, 白2: 0, 白3: 0, 橙1: supply.橙1 - n, 緑1: supply.緑1 - n };
}

const byTurn = (s: State) => ordered(s.seats, s.board.first);

export function beginRound(s: State, random: Random) {
  const b = s.board;
  b.round++;
  b.phase = "fortune";
  b.signal = 0;
  b.first = (b.settings.first + b.round - 1) % s.seats.length;
  for (const p of s.seats) {
    const { id, index, score, rubies, drop, tube, red, bottle } = p;
    const h = s.hidden[index];
    s.seats[index] = { ...newSeat(id, index), score, startScore: score, rubies, drop, tube, red, bottle };
    s.hidden[index] = { ...newHidden(), bag: h.bag, decision: h.decision };
  }
  log(s, s.seats[b.first], `第${b.round}回を開始${b.round === 2 ? "・黄を解禁" : b.round === 3 ? "・紫を解禁" : ""}`);
  if (b.round === 6) {
    for (const p of byTurn(s)) {
      s.hidden[p.index].bag.push("白1");
      log(s, p, "取り置きの白1を追加");
    }
  }
  openFortune(s, random);
}

function beginBrew(s: State) {
  const b = s.board;
  b.phase = b.settings.simultaneous || b.round === 9 ? "signal" : "brew";
  b.signal = b.phase === "signal" ? 1 : 0;
  for (const p of byTurn(s)) {
    p.origin = Math.min(52, p.drop + p.tails);
    const h = s.hidden[p.index];
    h.freeReturn = b.card === 19;
    log(s, p, `起点 #${p.origin}（雫 #${p.drop}・しっぽ${p.tails}本）`);
    if (b.card === 21) {
      p.retry = "available";
      h.checkpoint = { bag: [...h.bag], seat: structuredClone(p) };
    }
    ready(s, p);
  }
}

export function isParticipant(s: State, p: Seat): boolean {
  switch (s.board.phase) {
    case "compare":
      return true;
    case "signal":
      return !p.stopped;
    case "reds":
      return !!p.red.length && end(p) < 52;
    case "rights":
      return p.stopped === "バースト" && !p.protected;
    default:
      return false;
  }
}

/** 伏せた手をすべて一度だけ公開。同時選択中は袋も履歴も変化させない。 */
function reveal(s: State, random: Random) {
  const phase = s.board.phase;
  if (phase === "compare") compareSamples(s);
  const players = byTurn(s).filter((p) => isParticipant(s, p));
  if (phase === "signal") s.board.phase = "resolve";
  for (const p of players) {
    const h = s.hidden[p.index];
    const cmd = h.submitted!;
    h.submitted = null;
    if (phase === "signal" && cmd.type === "choose") {
      if (cmd.choice === "draw") draw(s, p, random);
      else stop(s, p, "ストップ");
    }
    if (phase === "reds" && cmd.type === "reds") {
      const plan = redPlan(p, cmd)!;
      p.pot.push(...plan);
      if (plan.length) p.double = false;
      p.red = p.red.filter((_, i) => !cmd.indices.includes(i));
      log(s, p, plan.length ? "保留から " + plan.map((t) => `${t.chip} → #${t.pos}`).join("・") : "赤をすべて保留");
    }
    if (phase === "rights" && cmd.type === "choose") {
      p.rights = cmd.choice === "D" ? "D" : "E";
      log(s, p, p.rights + "を選択");
    }
  }
}

function afterBrew(s: State) {
  s.board.phase = "after";
  for (const p of byTurn(s)) {
    if (s.board.card === 18 && p.stopped === "バースト") {
      s.queue.push({ kind: "neighbor", seat: (p.index + 1) % s.seats.length });
    }
    if (s.board.card === 22 && p.stopped !== "バースト" && end(p) < 52 && s.hidden[p.index].bag.length) {
      s.queue.push({ kind: "extra", seat: p.index });
    }
  }
}

function marks(s: State) {
  const b = s.board;
  b.phase = "marks";
  for (const p of byTurn(s)) {
    const cell = result(p);
    p.markRubies = cell.ruby ? gems(s, p, b.card === 17 ? 2 : 1, `判定 #${cell.pos}`) : 0;
    if (cell.ruby && b.card === 16) points(s, p, 2, "幸運の星");
    if (p.stopped !== "バースト" || p.protected) p.rights = "DE";
  }
  b.phase = "rights";
}

function scoreAndBuy(s: State) {
  const b = s.board;
  b.phase = "points";
  for (const p of byTurn(s)) {
    if (p.rights === "E") continue;
    p.d = result(p).vp;
    points(s, p, p.d, `判定 #${result(p).pos}`);
  }
  b.phase = "buy";
  for (const p of byTurn(s)) {
    if (p.rights === "D") continue;
    if (b.round === 9) {
      const { coins } = result(p);
      p.e = Math.floor(coins / 5);
      points(s, p, p.e, `評価${coins}を換算（余り${coins % 5}）`);
    } else s.queue.push({ kind: "buy", seat: p.index });
  }
}

function endCard(s: State) {
  const b = s.board;
  b.phase = "endCard";
  for (const p of byTurn(s)) {
    if (b.round !== 9) {
      // Fでも今回の最終配置は表示用の記録として残す。返納済みの現物は回収しない。
      s.hidden[p.index].bag.push(...p.order, ...p.pot.filter((t) => !t.returned).map((t) => t.chip));
    }
    if (b.card === 15 && p.white === 7) s.queue.push({ kind: "drop", seat: p.index, count: 1, optional: false });
    if (b.card === 24 && !p.bottle) {
      p.bottle = true;
      log(s, p, "魔法の薬で薬ビンを補充");
    }
  }
}

function spend(s: State) {
  s.board.phase = "rubies";
  for (const p of byTurn(s)) {
    if (s.board.round === 9) {
      p.f = Math.floor(p.rubies / 2);
      if (p.f) gems(s, p, -2 * p.f, "最終換算");
      points(s, p, p.f, `ルビーを換算（余り${p.rubies}）`);
    } else s.queue.push({ kind: "spend", seat: p.index });
  }
}

function closeRound(s: State, random: Random) {
  const { round, card, first } = s.board;
  const seats = s.seats.map((p) => ({
    ...p,
    active: false,
    committed: false,
    bagSize: s.hidden[p.index].bag.length,
    checking: 0,
  }));
  s.board.history.push({ round, card, first, seats });
  if (round === 9) s.board.phase = "finished";
  else beginRound(s, random);
}

/** 直列の効果と全員の待ち合わせを分け、自動処理だけの段階では入力を求めない。 */
export function advance(s: State, random: Random) {
  const b = s.board;
  while (true) {
    if (processTasks(s, random)) break;
    if (s.seats.some((p) => isParticipant(s, p) && !s.hidden[p.index].submitted)) break;
    if (b.phase === "resolve") settleBlue(s);
    if (s.hidden.some((h) => h.step)) break;
    switch (b.phase) {
      case "setup":
      case "finished":
        return refresh(s);
      case "compare":
        reveal(s, random);
        startRats(s);
        break;
      case "fortune":
        startRats(s);
        break;
      case "rats":
        beginBrew(s);
        break;
      case "signal":
        reveal(s, random);
        break;
      case "resolve":
        if (s.seats.some((p) => !p.stopped)) {
          b.phase = "signal";
          b.signal++;
        } else afterBrew(s);
        break;
      case "brew":
        afterBrew(s);
        break;
      case "after":
        b.phase = "reds";
        break;
      case "reds":
        reveal(s, random);
        startDice(s);
        break;
      case "dice":
        startColor(s, "black");
        break;
      case "black":
        startColor(s, "green");
        break;
      case "green":
        startColor(s, "purple");
        break;
      case "purple":
        marks(s);
        break;
      case "rights":
        reveal(s, random);
        scoreAndBuy(s);
        break;
      case "buy":
        endCard(s);
        break;
      case "endCard":
        spend(s);
        break;
      case "rubies":
        closeRound(s, random);
        break;
      default:
        throw new Error("自動処理の途中で停止しました");
    }
  }
  refresh(s);
}

export function refresh(s: State) {
  for (const p of s.seats) {
    const h = s.hidden[p.index];
    p.bagSize = h.bag.length;
    p.checking = h.candidates.length;
    p.committed = !!h.submitted;
    p.active =
      s.board.phase === "setup"
        ? p.id === s.board.hostId
        : !!h.step || s.queue[0]?.seat === p.index || (isParticipant(s, p) && !p.committed);
  }
}
