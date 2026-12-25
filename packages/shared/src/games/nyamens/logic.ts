import type { NyaMensState, NyaMensTrack, NyaRole } from "./types.js";

export function shuffleArray<T>(arr: T[], random = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function getHandSize(playerCount: number): number {
  if (playerCount === 2) return 6;
  if (playerCount === 3) return 5;
  if (playerCount === 4) return 4;
  return 3;
}

export function getEventCardCount(playerCount: number): number {
  return playerCount === 2 ? 6 : 5;
}

/** 役職プール（余り1〜2枚は廃棄されアサシンがいない可能性がある） */
export function getRolePool(playerCount: number): NyaRole[] {
  if (playerCount === 2) return ["nyamens", "nyamens", "assassin"];
  if (playerCount === 3) return ["nyamens", "nyamens", "nyamens", "assassin"];
  if (playerCount === 4) return ["nyamens", "nyamens", "nyamens", "nyamens", "assassin", "assassin"];
  return ["nyamens", "nyamens", "nyamens", "nyamens", "nyamens", "assassin", "assassin"];
}

export function canPlaceOnUp(card: number, track: NyaMensTrack): boolean {
  if (track.up.length === 0) return true;
  return card > track.up[track.up.length - 1]!;
}

export function canPlaceOnDown(card: number, track: NyaMensTrack): boolean {
  if (track.down.length === 0) return true;
  return card < track.down[track.down.length - 1]!;
}

export function canPlaceAnywhere(card: number, track: NyaMensTrack): boolean {
  return (
    canPlaceOnUp(card, track) ||
    canPlaceOnDown(card, track) ||
    track.recycleBox === null
  );
}

export function isRepairComplete(track: NyaMensTrack, burnedCards: number[]): boolean {
  const totalPlaced = track.up.length + track.down.length;
  return totalPlaced === 30 - burnedCards.length && track.recycleBox === null;
}

/** 一番上を手札に差し替えた後も列の昇順・降順を保てるか。 */
export function canNyaMensSwap(track: NyaMensTrack, lane: "up" | "down", card: number): boolean {
  const pile = track[lane];
  const previous = pile.at(-2);
  return pile.length > 0 && (previous === undefined || (lane === "up" ? card > previous : card < previous));
}

export function handsAndPileEmpty(state: NyaMensState): boolean {
  return !state.drawPile.length && state.playerOrder.every(id => !state.hands[id].length);
}

export function hasEmptyHand(state: NyaMensState): boolean {
  return state.playerOrder.some(id => !state.hands[id].length);
}

export function finishRepair(state: NyaMensState): NyaMensState {
  return {
    ...state, phase: "finished", eventQueue: [], eventTurnActive: false,
    selectedCards: {}, okamiActive: false, revealedCards: null,
    result: { winner: "nyamens", reason: "repair-complete" },
  };
}

export function enterVote(state: NyaMensState): NyaMensState {
  return {
    ...state, phase: "vote", votes: {}, eventQueue: [], eventTurnActive: false,
    selectedCards: {}, okamiActive: false, shirokuma: undefined, tuning: undefined,
  };
}

/** 公開時も、1枚ずつ置いた後も、残りのどれかに置き場がなければ修理失敗。 */
export function revealForRepair(state: NyaMensState, cards: number[]): NyaMensState {
  const revealed = {
    ...state, revealedCards: cards, selectedCards: {}, okamiActive: false, shirokuma: undefined,
  };
  if (!cards.length || cards.some(card => !canPlaceAnywhere(card, state.track))) return enterVote(revealed);
  return { ...revealed, phase: "repair" };
}

/** 通常手番・各イベントの共通の終わり。1・6で箱が空なら当番は手札が足りていても1枚引く。 */
export function enterDrawPhase(state: NyaMensState, extraDrawer?: string): NyaMensState {
  const drawQueue = state.playerOrder.filter(
    id => id === extraDrawer || state.hands[id].length < state.handSize
  );
  if (!drawQueue.length || !state.drawPile.length) return enterEventTurn(state);
  return {
    ...state, phase: "draw-cards", eventTurnActive: false,
    drawQueue, drawnCard: null, lastDrawer: undefined,
  };
}

/** 補充不要の場合も含め、当番を進めるのはここだけ。 */
export function enterEventTurn(state: NyaMensState): NyaMensState {
  return processNextEvent({
    ...state,
    repairDutyIndex: (state.repairDutyIndex + 1) % state.playerOrder.length,
    eventTurnActive: false,
    diceResult: null,
    selectedCards: {},
    revealedCards: null,
    readyPlayers: [],
    drawQueue: [],
    drawnCard: undefined,
    lastDrawer: undefined,
  });
}

/** 新しい当番はサイコロか、最後に引いたイベント1枚だけを担当する。 */
export function processNextEvent(state: NyaMensState): NyaMensState {
  if (handsAndPileEmpty(state)) return finishRepair(state);

  // 保存データは引いた順を維持し、山の上（末尾）から1枚取り出す。
  const event = state.eventQueue.at(-1);
  if (!event) return { ...state, phase: state.okamiActive ? "card-selection" : "dice-roll" };
  const next = { ...state, eventQueue: state.eventQueue.slice(0, -1), eventTurnActive: true };

  switch (event) {
    case "okami":
      // 全員から1枚ずつ集められないときは、確定できない選択画面に入らない。
      if (hasEmptyHand(next)) return enterVote(next);
      return { ...next, phase: "card-selection", okamiActive: true };
    case "shirokuma":
      return { ...next, phase: "event-shirokuma", shirokuma: {} };
    case "tuning": {
      const hand = next.hands[next.playerOrder[next.repairDutyIndex]];
      // 手札0枚は交換せず終了。手札があるのに交換できないときだけ失敗。
      if (!hand.length) return enterDrawPhase(next);
      if (!hand.some(card => canNyaMensSwap(next.track, "up", card) || canNyaMensSwap(next.track, "down", card))) {
        return enterVote(next);
      }
      return { ...next, phase: "event-tuning", tuning: {} };
    }
  }
}

export function checkVoteResult(state: NyaMensState): NyaMensState {
  const votes = state.votes!;
  const counts: Record<string, number> = {};
  for (const target of Object.values(votes)) {
    counts[target] = (counts[target] ?? 0) + 1;
  }

  let maxCount = 0;
  let maxTarget: string | null = null;
  let isTied = false;

  for (const [target, count] of Object.entries(counts)) {
    if (count > maxCount) {
      maxCount = count;
      maxTarget = target;
      isTied = false;
    } else if (count === maxCount) {
      isTied = true;
    }
  }

  const hasAssassin = Object.values(state.roles).some((r) => r === "assassin");
  const arrestTarget = isTied || maxTarget === "none" || maxTarget === null ? null : maxTarget;

  if (!arrestTarget) {
    // 逮捕なし
    const winner: "nyamens" | "assassin" = hasAssassin ? "assassin" : "nyamens";
    const reason = hasAssassin ? "missed-assassin" : "no-assassin";
    return { ...state, phase: "finished", result: { winner, reason } };
  }

  if (state.roles[arrestTarget] === "assassin") {
    return {
      ...state,
      phase: "finished",
      result: { winner: "nyamens", reason: "correct-arrest" },
    };
  } else {
    return {
      ...state,
      phase: "finished",
      result: { winner: "assassin", reason: "wrong-arrest" },
    };
  }
}
