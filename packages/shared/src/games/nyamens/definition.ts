import type { GameDefinition, GameLogEntry } from "../../types/game.js";
import {
  canNyaMensSwap,
  canPlaceAnywhere,
  canPlaceOnDown,
  canPlaceOnUp,
  checkVoteResult,
  enterDrawPhase,
  enterEventTurn,
  enterVote,
  finishRepair,
  getEventCardCount,
  getHandSize,
  getRolePool,
  handsAndPileEmpty,
  hasEmptyHand,
  isRepairComplete,
  revealForRepair,
  shuffleArray,
} from "./logic.js";
import type { NyaCard, NyaMensMove, NyaMensPlayerView, NyaMensState, NyaRole } from "./types.js";
import { NYAMENS_EVENT_NAMES, NYAMENS_RESULT_REASONS } from "./types.js";

export const nyaMensDefinition: GameDefinition<NyaMensState, NyaMensMove, NyaMensPlayerView> = {
  id: "nyamens",
  name: "ニャーメンズ",
  description: "アサシンが潜む協力修理ゲーム。全30枚のカードを順番に並べ修理を完成させよ！",
  minPlayers: 2,
  maxPlayers: 5,

  createInitialState(playerIds: string[], _hostId, runtime): NyaMensState {
    const playerCount = playerIds.length;
    const handSize = getHandSize(playerCount);
    const eventCardCount = getEventCardCount(playerCount);

    // 役職割り当て
    const rolePool = shuffleArray(getRolePool(playerCount), runtime?.random);
    const roles: Record<string, NyaRole> = {};
    for (let i = 0; i < playerIds.length; i++) {
      roles[playerIds[i]!] = rolePool[i]!;
    }

    // 数字カード 1〜30 をシャッフルして手札配布
    const numberedCards = shuffleArray(Array.from({ length: 30 }, (_, i) => i + 1), runtime?.random);
    const hands: Record<string, number[]> = {};
    let cardIdx = 0;
    for (const pid of playerIds) {
      hands[pid] = numberedCards.slice(cardIdx, cardIdx + handSize);
      cardIdx += handSize;
    }

    // イベントカードを必要枚数だけ選択
    const allEvents = [
      "okami", "okami", "okami",
      "shirokuma", "shirokuma",
      "tuning", "tuning",
    ] as const;
    const selectedEvents = shuffleArray([...allEvents], runtime?.random).slice(0, eventCardCount);

    // 残り数字カード + イベントカード → シャッフルしてドロー山
    const remainingNumbers = numberedCards.slice(cardIdx);
    const drawPile = shuffleArray([...remainingNumbers, ...selectedEvents], runtime?.random);

    return {
      phase: "role-reveal",
      playerOrder: playerIds,
      handSize,
      roles,
      hands,
      drawPile,
      burnedCards: [],
      track: { up: [], down: [], recycleBox: null },
      repairDutyIndex: 0,
      diceResult: null,
      okamiActive: false,
      selectedCards: {},
      revealedCards: null,
      eventQueue: [],
      readyPlayers: [],
      votes: null,
    };
  },

  parseMove(raw: unknown): NyaMensMove | null {
    if (typeof raw !== "object" || raw === null) return null;
    const m = raw as Record<string, unknown>;
    if (typeof m.type !== "string") return null;

    switch (m.type) {
      case "role-ready":
        return { type: "role-ready" };
      case "roll-dice":
        return { type: "roll-dice" };
      case "select-cards": {
        if (!Array.isArray(m.cards)) return null;
        if (!m.cards.every((c) => typeof c === "number" && Number.isInteger(c))) return null;
        return { type: "select-cards", cards: m.cards as number[] };
      }
      case "confirm-submission":
        return { type: "confirm-submission" };
      case "place-card": {
        if (typeof m.card !== "number" || !Number.isInteger(m.card)) return null;
        if (m.destination !== "up" && m.destination !== "down" && m.destination !== "recycle") return null;
        return { type: "place-card", card: m.card, destination: m.destination };
      }
      case "shirokuma-target": {
        if (typeof m.playerId !== "string") return null;
        return { type: "shirokuma-target", playerId: m.playerId };
      }
      case "tuning-swap": {
        if (m.trackChoice !== "up" && m.trackChoice !== "down") return null;
        if (typeof m.replacementCard !== "number" || !Number.isInteger(m.replacementCard)) return null;
        return {
          type: "tuning-swap",
          trackChoice: m.trackChoice,
          replacementCard: m.replacementCard,
        };
      }
      case "draw-card":
        return { type: "draw-card" };
      case "vote": {
        if (typeof m.target !== "string") return null;
        return { type: "vote", target: m.target as string | "none" };
      }
      default:
        return null;
    }
  },

  validateMove(state: NyaMensState, move: NyaMensMove, playerId: string): boolean {
    if (!state.playerOrder.includes(playerId)) return false;

    switch (state.phase) {
      case "role-reveal": {
        if (move.type !== "role-ready") return false;
        return !state.readyPlayers.includes(playerId);
      }

      case "dice-roll": {
        if (move.type !== "roll-dice") return false;
        return playerId === state.playerOrder[state.repairDutyIndex];
      }

      case "card-selection": {
        // 旧版で全員分がそろわないオオカミのまま保存された場合に限り、当番の確認で解決する。
        if (state.okamiActive && hasEmptyHand(state)) {
          return move.type === "confirm-submission" && playerId === state.playerOrder[state.repairDutyIndex];
        }
        if (move.type === "select-cards") {
          const hand = state.hands[playerId] ?? [];
          const { cards } = move;
          if (state.okamiActive && cards.length > 1) return false;
          if (new Set(cards).size !== cards.length) return false;
          return cards.every((c) => hand.includes(c));
        }
        if (move.type === "confirm-submission") {
          if (playerId !== state.playerOrder[state.repairDutyIndex]) return false;
          if (state.okamiActive) {
            return state.playerOrder.every(
              (pid) => (state.selectedCards[pid]?.length ?? 0) === 1
            );
          }
          const total = Object.values(state.selectedCards).reduce((s, c) => s + c.length, 0);
          // 全手札合計がサイコロ結果より少ない場合は、全手札を選択すればOK
          const totalHandCards = Object.values(state.hands).reduce((s, h) => s + h.length, 0);
          const effectiveRequired = Math.min(state.diceResult!, totalHandCards);
          return total === effectiveRequired;
        }
        return false;
      }

      case "repair": {
        if (move.type !== "place-card") return false;
        if (playerId !== state.playerOrder[state.repairDutyIndex]) return false;
        if (!state.revealedCards?.includes(move.card)) return false;
        const { track } = state;
        switch (move.destination) {
          case "up":
            return canPlaceOnUp(move.card, track);
          case "down":
            return canPlaceOnDown(move.card, track);
          case "recycle":
            return track.recycleBox === null;
          default:
            return false;
        }
      }

      case "event-shirokuma": {
        if (move.type !== "shirokuma-target") return false;
        if (playerId !== state.playerOrder[state.repairDutyIndex]) return false;
        return state.playerOrder.includes(move.playerId);
      }

      case "event-tuning": {
        if (move.type !== "tuning-swap") return false;
        if (playerId !== state.playerOrder[state.repairDutyIndex]) return false;
        const { trackChoice, replacementCard } = move;
        return state.hands[playerId].includes(replacementCard) &&
          canNyaMensSwap(state.track, trackChoice, replacementCard);
      }

      case "draw-cards": {
        if (move.type !== "draw-card") return false;
        const drawQueue = state.drawQueue ?? [];
        // ACK待ち: キューが空で drawnCard があれば lastDrawer からのみ許可（オーバーレイ閉幕ACK）
        if (drawQueue.length === 0) {
          return state.drawnCard != null && state.lastDrawer === playerId;
        }
        return drawQueue[0] === playerId;
      }

      case "vote": {
        if (move.type !== "vote") return false;
        if (state.votes?.[playerId] !== undefined) return false;
        if (move.target !== "none" && !state.playerOrder.includes(move.target)) return false;
        return true;
      }

      default:
        return false;
    }
  },

  applyMove(state: NyaMensState, move: NyaMensMove, playerId: string, runtime): NyaMensState {
    switch (state.phase) {
      case "role-reveal": {
        if (move.type !== "role-ready") return state;
        const readyPlayers = [...state.readyPlayers, playerId];
        if (readyPlayers.length === state.playerOrder.length) {
          return { ...state, readyPlayers, phase: "dice-roll" };
        }
        return { ...state, readyPlayers };
      }

      case "dice-roll": {
        if (move.type !== "roll-dice") return state;
        const roll = Math.floor((runtime?.random ?? Math.random)() * 6) + 1;

        if (roll === 1 || roll === 6) {
          const box = state.track.recycleBox;
          const next = { ...state, diceResult: roll, track: { ...state.track, recycleBox: null } };
          if (box !== null) {
            if (roll === 1) next.burnedCards = [...state.burnedCards, box];
            else next.hands = { ...state.hands, [playerId]: [...state.hands[playerId], box] };
          }
          // 補充なしで当番が交代しても、直前の出目を表示する。
          return { ...enterDrawPhase(next, box === null ? playerId : undefined), diceResult: roll };
        }

        // 通常ロール (2〜5)
        return {
          ...state,
          diceResult: roll,
          selectedCards: {},
          phase: "card-selection",
        };
      }

      case "card-selection": {
        if (move.type === "select-cards") {
          return {
            ...state,
            selectedCards: { ...state.selectedCards, [playerId]: move.cards },
          };
        }
        if (move.type === "confirm-submission") {
          if (state.okamiActive && hasEmptyHand(state)) {
            return handsAndPileEmpty(state) ? finishRepair(state) : enterVote(state);
          }
          // 全選択カードを集めてシャッフル
          const allCards = Object.values(state.selectedCards).flat();
          const shuffled = shuffleArray(allCards, runtime?.random);
          // 各プレイヤーの手札から選択カードを削除
          const newHands = { ...state.hands };
          for (const [pid, cards] of Object.entries(state.selectedCards)) {
            let hand = [...(newHands[pid] ?? [])];
            for (const card of cards) {
              const idx = hand.indexOf(card);
              if (idx >= 0) hand.splice(idx, 1);
            }
            newHands[pid] = hand;
          }
          return revealForRepair({ ...state, hands: newHands }, shuffled);
        }
        return state;
      }

      case "repair": {
        if (move.type !== "place-card") return state;

        if (state.revealedCards?.some(card => !canPlaceAnywhere(card, state.track))) {
          return enterVote(state);
        }

        const { card, destination } = move;
        const newRevealed = state.revealedCards!.filter((c) => c !== card);
        const newTrack = { ...state.track };

        if (destination === "up") {
          newTrack.up = [...newTrack.up, card];
        } else if (destination === "down") {
          newTrack.down = [...newTrack.down, card];
        } else {
          newTrack.recycleBox = card;
        }

        if (newRevealed.length) return revealForRepair({ ...state, track: newTrack }, newRevealed);

        const placed = { ...state, track: newTrack, revealedCards: null };
        return isRepairComplete(newTrack, state.burnedCards) ? finishRepair(placed) : enterDrawPhase(placed);
      }

      case "draw-cards": {
        if (move.type !== "draw-card") return state;
        const drawQueue = state.drawQueue ?? [];

        // ACK待ち状態（最後のカードを引いた後、オーバーレイ閉幕まで待機） → 次フェーズへ
        if (drawQueue.length === 0) {
          return enterEventTurn(state);
        }

        const drawer = drawQueue[0]!;
        if (playerId !== drawer) return state;

        // 旧形式で山札が空のまま補充待ちになっていた席の復帰用。
        if (state.drawPile.length === 0) {
          const newDrawQueue = drawQueue.slice(1);
          if (newDrawQueue.length === 0) {
            return enterEventTurn(state);
          }
          // drawnCard・lastDrawer をクリアしないと前回引いたイベントカードが再表示されてしまう
          return { ...state, drawQueue: newDrawQueue, drawnCard: undefined, lastDrawer: undefined };
        }

        const pile = [...state.drawPile];
        const drawn = pile.shift() as NyaCard;
        let newHands = { ...state.hands };
        let newEventQueue = [...state.eventQueue];
        let newDrawQueue = [...drawQueue];

        if (typeof drawn === "number") {
          newHands[drawer] = [...(newHands[drawer] ?? []), drawn];
          if ((newHands[drawer]?.length ?? 0) >= state.handSize) {
            newDrawQueue = newDrawQueue.slice(1); // 補充完了 → 次のプレイヤーへ
          }
        } else {
          // イベントカード → キューに追加し手番継続
          newEventQueue = [...newEventQueue, drawn];
        }

        // 山札の最後の1枚も、引いた本人の確認を待つ。後続の席に空引きは求めない。
        return {
          ...state,
          hands: newHands,
          drawPile: pile,
          eventQueue: newEventQueue,
          drawQueue: pile.length ? newDrawQueue : [],
          drawnCard: drawn,
          lastDrawer: drawer,
        };
      }

      case "event-shirokuma": {
        if (move.type !== "shirokuma-target") return state;
        const targetHand = state.hands[move.playerId] ?? [];
        if (targetHand.length === 0) {
          // 手札が空で実行不可 → 修理失敗
          return enterVote(state);
        }
        const randomIndex = Math.floor((runtime?.random ?? Math.random)() * targetHand.length);
        const pickedCard = targetHand[randomIndex]!;
        const newTargetHand = targetHand.filter((_, i) => i !== randomIndex);
        const newHands = { ...state.hands, [move.playerId]: newTargetHand };
        return revealForRepair({ ...state, hands: newHands }, [pickedCard]);
      }

      case "event-tuning": {
        if (move.type !== "tuning-swap") return state;
        const { trackChoice, replacementCard } = move;
        const dutyPlayer = state.playerOrder[state.repairDutyIndex]!;
        const newTrack = { ...state.track };

        let returnedCard: number;
        if (trackChoice === "up") {
          returnedCard = newTrack.up[newTrack.up.length - 1]!;
          newTrack.up = [...newTrack.up.slice(0, -1), replacementCard];
        } else {
          returnedCard = newTrack.down[newTrack.down.length - 1]!;
          newTrack.down = [...newTrack.down.slice(0, -1), replacementCard];
        }

        // 当番の手札: replacementCard を消費し returnedCard を追加
        const dutyHand = [...(state.hands[dutyPlayer] ?? [])];
        const replIdx = dutyHand.indexOf(replacementCard);
        if (replIdx >= 0) dutyHand.splice(replIdx, 1);
        dutyHand.push(returnedCard);

        const newState: NyaMensState = {
          ...state,
          track: newTrack,
          hands: { ...state.hands, [dutyPlayer]: dutyHand },
          tuning: undefined,
        };
        return enterDrawPhase(newState);
      }

      case "vote": {
        if (move.type !== "vote") return state;
        const newVotes = { ...state.votes!, [playerId]: move.target };
        const voteState = { ...state, votes: newVotes };
        if (state.playerOrder.every((pid) => newVotes[pid] !== undefined)) {
          return checkVoteResult(voteState);
        }
        return voteState;
      }

      default:
        return state;
    }
  },

  getStatus(state: NyaMensState) {
    return state.phase === "finished" ? "finished" : "playing";
  },

  getRanking(state: NyaMensState): string[] | null {
    if (!state.result) return null;
    const nyamenIds = state.playerOrder.filter((id) => state.roles[id] === "nyamens");
    const assassinIds = state.playerOrder.filter((id) => state.roles[id] === "assassin");
    if (state.result.winner === "nyamens") {
      return [...nyamenIds, ...assassinIds];
    }
    return [...assassinIds, ...nyamenIds];
  },

  getLogEntries(prev: NyaMensPlayerView, next: NyaMensPlayerView): GameLogEntry[] {
    const entries: GameLogEntry[] = [];

    // ロール確認完了
    if (prev.phase === "role-reveal" && next.phase === "dice-roll") {
      entries.push({ playerId: next.playerOrder[0]!, message: "全員が役職を確認しました" });
      return entries;
    }

    // サイコロ（1/6 は補充不要時に dice-roll→dice-roll 遷移でも diceResult が保持される）
    if (prev.phase === "dice-roll" && next.diceResult != null &&
        (next.phase !== prev.phase || next.repairDutyIndex !== prev.repairDutyIndex)) {
      const pid = prev.playerOrder[prev.repairDutyIndex]!;
      let tag: string | undefined;
      let tagColor: string | undefined;
      if ((next.diceResult === 1 || next.diceResult === 6) && prev.track.recycleBox === null) {
        tag = prev.drawPileCount ? "追加補充" : "山札切れ";
      } else if (next.diceResult === 1) {
        tag = "焼却";
        tagColor = "#dc2626";
      } else if (next.diceResult === 6) {
        tag = "リサイクル";
        tagColor = "#16a34a";
      }
      entries.push({ playerId: pid, message: `「${next.diceResult}」が出ました`, tag, tagColor });
    }

    // 焼却（burnedCards 増加）
    if (next.burnedCards.length > prev.burnedCards.length) {
      const pid = prev.playerOrder[prev.repairDutyIndex]!;
      entries.push({ playerId: pid, message: "カードが廃棄されました" });
    }

    // 同種の連続イベントも山札が減るたびに記録する。数字札の値はログに残さない。
    if (next.drawPileCount < prev.drawPileCount && next.lastDrawer) {
      const message = typeof next.drawnCard === "string"
        ? `「${NYAMENS_EVENT_NAMES[next.drawnCard]}」を引きました`
        : "カードを引きました";
      entries.push({ playerId: next.lastDrawer, message });
    }

    if (next.phase === "finished" && prev.phase !== "finished" && next.result) {
      const { winner, reason } = next.result;
      const name = winner === "nyamens" ? "ニャーメンズ" : "アサシン";
      entries.push({
        playerId: next.playerOrder[0]!,
        message: `${name}の勝利！${NYAMENS_RESULT_REASONS[reason]}`,
        tag: reason === "repair-complete" ? "修理完了" : "投票結果",
        tagColor: winner === "nyamens" ? "#16a34a" : "#dc2626",
      });
    }

    return entries;
  },

  getCurrentPlayerId(state: NyaMensState | NyaMensPlayerView): string {
    const dutyPlayer = state.playerOrder[state.repairDutyIndex] ?? state.playerOrder[0]!;
    switch (state.phase) {
      // 全員同時入力フェーズ：特定の手番プレイヤーなし
      case "role-reveal":
      case "card-selection":
      case "vote":
        return "";
      case "draw-cards":
        return state.drawQueue?.[0] ?? state.lastDrawer ?? dutyPlayer;
      default:
        return dutyPlayer;
    }
  },

  getPlayerView(state: NyaMensState, playerId: string): NyaMensPlayerView {
    const myRole = state.roles[playerId] ?? "nyamens";
    const isFinished = state.phase === "finished";

    let assassinIds: string[] = [];
    let revealedRoles: Record<string, NyaRole> | undefined;

    if (isFinished) {
      revealedRoles = { ...state.roles };
      assassinIds = state.playerOrder.filter((id) => state.roles[id] === "assassin");
    } else if (myRole === "assassin") {
      assassinIds = state.playerOrder.filter(
        (id) => state.roles[id] === "assassin" && id !== playerId
      );
    }

    // 最後に引いたプレイヤーで判定（キューが進んでも正しく自分のカードと判定できる)
    const isCurrentDrawer =
      state.phase === "draw-cards" && state.drawnCard != null && state.lastDrawer === playerId;
    const drawnCard: NyaCard | null =
      state.drawnCard == null
        ? null
        : isCurrentDrawer
          ? state.drawnCard // 自分が引いた → 実際のカード
          : typeof state.drawnCard !== "number"
            ? state.drawnCard // イベントカード → 全員に公開
            : null; // 他人の数字カード → 非公開

    return {
      phase: state.phase,
      playerOrder: state.playerOrder,
      handSize: state.handSize,
      myRole,
      assassinIds,
      myHand: state.hands[playerId] ?? [],
      otherHandCounts: Object.fromEntries(
        state.playerOrder
          .filter((id) => id !== playerId)
          .map((id) => [id, (state.hands[id] ?? []).length])
      ),
      drawPileCount: state.drawPile.length,
      burnedCards: state.burnedCards,
      track: state.track,
      repairDutyIndex: state.repairDutyIndex,
      diceResult: state.diceResult,
      okamiActive: state.okamiActive,
      mySelectedCards: state.selectedCards[playerId] ?? [],
      totalSelectedCount: Object.values(state.selectedCards).reduce(
        (s, c) => s + c.length,
        0
      ),
      otherSelectedCounts: Object.fromEntries(
        state.playerOrder
          .filter((id) => id !== playerId)
          .map((id) => [id, (state.selectedCards[id] ?? []).length])
      ),
      revealedCards: state.revealedCards,
      eventQueue: [...state.eventQueue].reverse(),
      readyPlayers: state.readyPlayers,
      shirokuma: state.shirokuma,
      tuning: state.tuning,
      drawQueue: state.drawQueue ?? [],
      drawnCard,
      lastDrawer: state.lastDrawer,
      eventTurnActive: state.eventTurnActive ?? false,
      votes: state.votes && !isFinished
        ? Object.fromEntries(Object.entries(state.votes).map(([id, target]) => [id, id === playerId ? target : null]))
        : state.votes,
      result: state.result,
      revealedRoles,
    };
  },
};
