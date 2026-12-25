import { supplies, type Resource } from "./cards.js";
import {
  active,
  candidates,
  getHellapagosView,
  living,
  pending,
  shortage,
  storm,
  supplyNames,
  unserved,
} from "./common.js";
import { add, consume, eliminate, equipped, neighbor, note, paralyze, phase } from "./state.js";
import type { HellapagosBoard, HellapagosNeed, HellapagosState } from "./types.js";

function clearVote(s: HellapagosState) {
  s.votes = {};
  s.board.ballot = null;
  s.board.nominee = null;
  s.board.asked = false;
}

function finish(s: HellapagosState, success: boolean) {
  const b = s.board;
  clearVote(s);
  b.need = null;
  b.outcome = {
    reason: success ? (storm(b) ? "嵐で出航" : "通常出航") : living(b).length ? "嵐で出航失敗" : "全滅",
    escaped: success ? living(b) : [],
  };
  s.trades = [];
  s.peeks = b.seats.map(() => []);
  phase(b, "finished");
  note(b, b.leader, b.outcome.reason);
}

function nextDay(s: HellapagosState) {
  const b = s.board;
  b.leader =
    b.tomorrow !== null && !b.seats[b.tomorrow].death ? b.tomorrow : neighbor(b, b.tomorrow ?? b.leader);
  b.day++;
  b.tomorrow = b.immune = null;
  b.voyage = false;
  s.trades = [];
  s.reservations = b.seats.map(() => []);
  phase(b, "dawn");
  note(b, b.leader, "新しい朝。リーダーに就任");
}

export function dusk(s: HellapagosState) {
  const b = s.board;
  clearVote(s);
  b.need = null;
  b.secured = { water: [], food: [] };
  b.conceded = [];
  b.voyage = true;
  phase(b, "dusk");
}

// 出航に必要な資源は配給済みの分と別。普通の日の予約は成立時だけ消費する。
function embark(s: HellapagosState) {
  const b = s.board;
  const { reserved } = getHellapagosView(s, b.seats[b.leader].id);
  const need = (["rafts", "water", "food"] as const).find(
    (r) => shortage(b, r) > (r === "rafts" ? 0 : reserved[r]),
  );
  if (!need) {
    for (const [i, keys] of s.reservations.entries()) {
      for (const key of keys) {
        const { kind } = s.hands[i].find((c) => c.key === key)!;
        const { resource, amount, unsafe } = supplies[kind]!;
        consume(s, i, key);
        b.secured[resource].push(i);
        if (amount > 1) add(b, i, resource, amount - 1);
        if (unsafe) paralyze(s, i);
      }
    }
    finish(s, true);
  } else if (storm(b)) {
    if (b.need !== need) startShortage(s, need);
  } else nextDay(s);
}

function startShortage(s: HellapagosState, need: HellapagosNeed) {
  const b = s.board;
  clearVote(s);
  b.need = need;
  b.conceded = [];
  phase(b, !b.voyage && !b[need] ? "individual" : "discuss");
  note(
    b,
    b.leader,
    (b.voyage ? "航海用の" : "今日の") + supplyNames[need] + "があと" + shortage(b, need) + "人分",
  );
}

function ration(s: HellapagosState, need: Resource) {
  const b = s.board;
  if (shortage(b, need)) {
    if (b.need !== need) startShortage(s, need);
    return;
  }
  const cost = unserved(b, need).length;
  b[need] -= cost;
  note(b, b.leader, supplyNames[need] + "の配給完了（共有から" + cost + "人分）");
  b.secured[need] = [];
  if (need === "water") ration(s, "food");
  else dusk(s);
}

function resolve(s: HellapagosState) {
  const b = s.board;
  if (!living(b).length) finish(s, false);
  else if (b.voyage) embark(s);
  else ration(s, b.need === "food" ? "food" : "water");
}

function dropUnserved(s: HellapagosState, random = Math.random) {
  const b = s.board;
  eliminate(s, unserved(b, b.need!), b.need === "water" ? "水不足" : "食料不足", undefined, random);
  resolve(s);
}

function nominate(s: HellapagosState, target: number) {
  s.board.nominee = target;
  phase(s.board, "rescue");
  note(s.board, target, "指名された。救済を待っています");
}

function countVotes(s: HellapagosState) {
  const b = s.board,
    ballot = b.ballot!;
  for (const voter of ballot.submitted) {
    if (ballot.revealed[voter] !== undefined) continue;
    const weight = voter === ballot.double ? 2 : 1;
    note(b, voter, "第" + b.round + "回・" + (s.votes[voter] + 1) + "番席へ" + weight + "票");
  }
  ballot.revealed = { ...s.votes };
  const scores = b.seats.map(() => 0);
  for (const i of ballot.submitted) scores[s.votes[i]] += i === ballot.double ? 2 : 1;
  if (ballot.crystal !== null && s.votes[ballot.crystal] === undefined) {
    phase(b, "crystal");
    return;
  }
  const top = Math.max(...scores);
  const tied = ballot.candidates.filter((i) => scores[i] === top);
  if (tied.length === 1) nominate(s, tied[0]);
  else {
    ballot.tied = tied;
    phase(b, "tie");
  }
}

function startVote(s: HellapagosState) {
  const b = s.board;
  clearVote(s);
  const targets = candidates(b);
  if (!targets.length || (b.voyage && living(b).length === 1)) {
    phase(b, "discuss");
    return;
  }
  if (targets.length === 1) return nominate(s, targets[0]);
  const voters = living(b).filter((i) => active(b, i));
  b.ballot = {
    candidates: targets,
    voters,
    submitted: [],
    revealed: {},
    tied: [],
    crystal: voters.find((i) => equipped(s, i, "orb")) ?? null,
    double: voters.find((i) => equipped(s, i, "club")) ?? null,
  };
  b.round++;
  phase(b, "vote");
  note(b, b.leader, "第" + b.round + "回投票・" + supplyNames[b.need!] + "不足");
  if (!pending(b).length) countVotes(s);
}

export function castVote(s: HellapagosState, i: number, target: number) {
  const b = s.board;
  if (b.phase === "tie") return nominate(s, target);
  s.votes[i] = target;
  b.ballot!.submitted.push(i);
  if (b.phase === "crystal" || !pending(b).length) countVotes(s);
}

export function concede(s: HellapagosState, i: number, random = Math.random) {
  const b = s.board;
  if (b.phase === "confirm") {
    b.conceded.push(i);
    if (!pending(b).length) dropUnserved(s, random);
  } else {
    eliminate(s, [i], b.voyage ? "乗船不可" : b.need === "water" ? "水不足" : "食料不足", undefined, random);
    revisit(s, b, random);
  }
}

export function advanceSurvival(s: HellapagosState, random = Math.random) {
  const b = s.board;
  switch (b.phase) {
    case "camp":
      ration(s, "water");
      break;
    case "dusk":
      embark(s);
      break;
    case "individual":
      phase(b, "confirm");
      break;
    case "discuss":
      if (b.voyage && (!candidates(b).length || living(b).length === 1)) finish(s, false);
      else if (!candidates(b).length) dropUnserved(s, random);
      else startVote(s);
      break;
  }
}

// 共有数・対象の変化を反映。解決した水を食料処理中に再配給しない。
export function revisit(s: HellapagosState, before: HellapagosBoard, random = Math.random) {
  const b = s.board,
    need = b.need;
  if (!living(b).length) return finish(s, false);
  if (!need || b.interrupt) return;
  if (b.phase === "confirm" && !pending(b).length) return dropUnserved(s, random);
  if (!shortage(b, need) || (b.voyage && need === "food" && shortage(b, "water"))) return resolve(s);
  const targets = candidates(b);
  if (b.nominee !== null) {
    if (!targets.includes(b.nominee) || shortage(b, need) < shortage(before, need)) startVote(s);
  } else if (b.ballot) {
    const ballot = b.ballot;
    const changed =
      targets.length !== ballot.candidates.length ||
      ballot.voters.some((i) => !active(b, i)) ||
      (b.phase === "vote" &&
        ballot.voters.some(
          (i) =>
            equipped(s, i, "orb") !== (i === ballot.crystal) ||
            equipped(s, i, "club") !== (i === ballot.double),
        ));
    if (changed) startVote(s);
  }
}
