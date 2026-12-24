/**
 * 音速飯点（ソニックレストラン）- GameDefinition 実装
 */

import type { GameDefinition, GameLogEntry } from "../../types/game.js";
import {
  buildMenuTree,
  createDeck,
  getMenuName,
  hasAnyPlayableCard,
  shuffleArray
} from "./logic.js";
import type {
  Card,
  CompletedMenu,
  SonicRestaurantMove,
  SonicRestaurantState,
} from "./types.js";

export const sonicRestaurantGame: GameDefinition<
  SonicRestaurantState,
  SonicRestaurantMove
> = {
  id: "sonic-restaurant",
  name: "音速飯点",
  description:
    "中華料理の具材カードをスピード勝負で重ねて、いち早く手札を無くせ！",
  minPlayers: 2,
  maxPlayers: 6,

  createInitialState(playerIds: string[], _hostId, runtime): SonicRestaurantState {
    // カードデッキを生成してシャッフル
    const deck = shuffleArray(createDeck(), runtime?.random);

    // 均等配布
    const hands: Record<string, Card[]> = {};
    const cardsPerPlayer = Math.floor(deck.length / playerIds.length);
    let cardIndex = 0;

    // まず各プレイヤーに均等に配布
    for (const playerId of playerIds) {
      hands[playerId] = deck.slice(cardIndex, cardIndex + cardsPerPlayer);
      cardIndex += cardsPerPlayer;
    }

    // 余りカードがあれば、先頭プレイヤーから順番に1枚ずつ追加配布
    const remainingCards = deck.slice(cardIndex);
    for (let i = 0; i < remainingCards.length; i++) {
      const playerId = playerIds[i % playerIds.length];
      hands[playerId].push(remainingCards[i]);
    }

    // メニュー木構造を構築
    const menuTree = buildMenuTree();

    return {
      phase: "countdown",
      playerIds,
      hands,
      currentPath: [],
      currentNode: menuTree,
      playedCardsHistory: [],
      lastCompletedMenu: null,
      finishedOrder: [],
      finished: false,
    };
  },

  parseMove(raw: unknown): SonicRestaurantMove | null {
    if (typeof raw !== "object" || raw === null) return null;
    const m = raw as Record<string, unknown>;
    if (typeof m.type !== "string") return null;
    if (m.type === "countdown-complete") {
      return { type: "countdown-complete" };
    }
    if (m.type === "play-card") {
      if (typeof m.card !== "string") return null;
      if (typeof m.handIndex !== "number" || !Number.isInteger(m.handIndex)) return null;
      return { type: "play-card", card: m.card as Card, handIndex: m.handIndex };
    }
    return null;
  },

  validateMove(
    state: SonicRestaurantState,
    move: SonicRestaurantMove,
    playerId: string
  ): boolean {
    if (move.type === "countdown-complete") {
      return state.phase === "countdown";
    }

    // play-card
    if (state.phase === "countdown") return false;

    const hand = state.hands[playerId];
    if (!hand) return false;
    if (move.handIndex < 0 || move.handIndex >= hand.length) return false;
    if (hand[move.handIndex] !== move.card) return false;
    if (state.finishedOrder.includes(playerId)) return false;

    if (move.card === "とりけし") return true;

    // 通常カードは現在ノードの子として存在するか確認
    // JSONシリアライズ後の復元時にMapがオブジェクトになる場合があるため両方に対応
    const children = state.currentNode.children;
    if (children instanceof Map) {
      return children.has(move.card);
    } else {
      return move.card in children;
    }
  },

  applyMove(
    state: SonicRestaurantState,
    move: SonicRestaurantMove,
    playerId: string,
    runtime,
  ): SonicRestaurantState {
    // カウントダウン完了の処理
    if (move.type === "countdown-complete") {
      if (state.phase === "countdown") {
        return {
          ...state,
          phase: "playing",
        };
      }
      return state;
    }

    // カウントダウン中は通常の手は処理しない
    if (state.phase === "countdown") {
      return state;
    }

    // 【防御的チェック】非ターン制ゲームでは、validateMove通過後に
    // 状態が変わる可能性があるため、applyMove内でも再検証
    const hand = state.hands[playerId];
    if (!hand || move.handIndex < 0 || move.handIndex >= hand.length || hand[move.handIndex] !== move.card) {
      // 不正な手の場合、状態を変更せずそのまま返す
      return state;
    }

    // 既に上がっているプレイヤーの手は無視
    if (state.finishedOrder.includes(playerId)) {
      return state;
    }

    // とりけし以外のカードは、現在ノードの子として存在するか確認
    const children = state.currentNode.children;
    const hasCard = children instanceof Map 
      ? children.has(move.card) 
      : move.card in children;
    if (move.card !== "とりけし" && !hasCard) {
      // 不正な手の場合、状態を変更せずそのまま返す
      return state;
    }

    // 直前の完成メニューをリセット（新しいカードが出された時点でクリア）
    let lastCompletedMenu: CompletedMenu | null = null;

    // 出されたカードを履歴に追加
    const playedCardsHistory = [...state.playedCardsHistory, move.card];

    // 手札からカードを削除（指定されたインデックスのカードのみ）
    const newHand = [...hand.slice(0, move.handIndex), ...hand.slice(move.handIndex + 1)];
    const hands = {
      ...state.hands,
      [playerId]: newHand,
    };

    // 【とりけしカード】の処理
    if (move.card === "とりけし") {
      // 手札が0になったら上がり
      let finishedOrder = state.finishedOrder;
      if (newHand.length === 0) {
        finishedOrder = [...finishedOrder, playerId];
      }

      // currentPath が空でない場合のみルートに戻る（no-op 防止）
      if (state.currentPath.length > 0) {
        return {
          ...state,
          hands,
          playedCardsHistory,
          lastCompletedMenu,
          currentPath: [],
          currentNode: buildMenuTree(), // ルートに戻る
          finishedOrder,
        };
      } else {
        // rootで「とりけし」が出された場合は何もしない（no-op）
        return {
          ...state,
          hands,
          playedCardsHistory,
          lastCompletedMenu,
          finishedOrder,
        };
      }
    }

    // 【通常カード】の処理
    const childrenMap = state.currentNode.children;
    const nextNode = childrenMap instanceof Map
      ? childrenMap.get(move.card)!
      : (childrenMap as any)[move.card];
    const newPath = [...state.currentPath, move.card];

    // メニュー完成判定
    if (nextNode.isComplete) {
      const menuName = getMenuName(newPath);
      lastCompletedMenu = {
        name: menuName || "不明なメニュー",
        cards: newPath,
        completedBy: playerId,
        timestamp: runtime?.now() ?? Date.now(),
      };

      // 完成したらルートに戻る
      const rootNode = buildMenuTree();

      // 手札が0になったら上がり
      let finishedOrder = state.finishedOrder;
      if (newHand.length === 0) {
        finishedOrder = [...finishedOrder, playerId];
      }

      return {
        ...state,
        hands,
        playedCardsHistory,
        lastCompletedMenu,
        currentPath: [],
        currentNode: rootNode,
        finishedOrder,
      };
    }

    // メニュー構築中
    // 手札が0になったら上がり
    let finishedOrder = state.finishedOrder;
    if (newHand.length === 0) {
      finishedOrder = [...finishedOrder, playerId];
    }

    return {
      ...state,
      hands,
      playedCardsHistory,
      lastCompletedMenu,
      currentPath: newPath,
      currentNode: nextNode,
      finishedOrder,
    };
  },

  getStatus(state: SonicRestaurantState): "playing" | "finished" {
    if (state.finished) {
      return "finished";
    }

    // 全員上がった、または残りプレイヤーが1人になった
    const remainingPlayers = state.playerIds.length - state.finishedOrder.length;
    if (remainingPlayers <= 1) {
      return "finished";
    }

    // 誰も出せないカードしかない場合
    const anyoneCanPlay = state.playerIds.some((id) => {
      if (state.finishedOrder.includes(id)) return false;
      return hasAnyPlayableCard(state, id);
    });

    return anyoneCanPlay ? "playing" : "finished";
  },

  getRanking(state: SonicRestaurantState): string[] | null {
    // 完全な順位リストを返す
    const ranking = [...state.finishedOrder];
    
    // 残りプレイヤーを手札枚数の少ない順に追加
    const remainingPlayers = state.playerIds.filter(
      (id) => !state.finishedOrder.includes(id)
    );
    remainingPlayers.sort((a, b) => {
      const aCards = state.hands[a]?.length || 0;
      const bCards = state.hands[b]?.length || 0;
      return aCards - bCards;
    });
    ranking.push(...remainingPlayers);
    
    return ranking.length > 0 ? ranking : null;
  },

  getCurrentPlayerId(state: SonicRestaurantState): string {
    // 非ターン制のため、全員が常に行動可能（空文字を返す）
    return "";
  },

  getLogEntries(prevState: SonicRestaurantState, newState: SonicRestaurantState): GameLogEntry[] {
    const entries: GameLogEntry[] = [];

    // カウントダウン完了
    if (prevState.phase === "countdown" && newState.phase === "playing") {
      entries.push({ playerId: newState.playerIds[0]!, message: "ゲーム開始！" });
      return entries;
    }

    // カードが出された
    if (newState.playedCardsHistory.length > prevState.playedCardsHistory.length) {
      const card = newState.playedCardsHistory[newState.playedCardsHistory.length - 1]!;

      // 誰が出したか：手札枚数が減ったプレイヤーを探す
      let cardPlayerId = newState.playerIds[0]!;
      for (const pid of newState.playerIds) {
        const prevLen = prevState.hands[pid]?.length ?? 0;
        const newLen = newState.hands[pid]?.length ?? 0;
        if (newLen < prevLen) {
          cardPlayerId = pid;
          break;
        }
      }

      const message = card === "とりけし" ? "とりけしを使いました" : `「${card}」を出しました`;
      entries.push({ playerId: cardPlayerId, message });

      // メニュー完成
      if (newState.lastCompletedMenu &&
          newState.lastCompletedMenu !== prevState.lastCompletedMenu) {
        entries.push({
          playerId: newState.lastCompletedMenu.completedBy,
          message: `「${newState.lastCompletedMenu.name}」を完成しました！`,
          tag: "完成",
          tagColor: "#16a34a",
        });
      }

      // 上がり
      const newlyFinished = newState.finishedOrder.filter(
        (id) => !prevState.finishedOrder.includes(id)
      );
      for (const pid of newlyFinished) {
        entries.push({ playerId: pid, message: "上がりました！", tag: "上がり", tagColor: "#6366f1" });
      }
    }

    return entries;
  },

  getPlayerView(
    state: SonicRestaurantState,
    playerId: string
  ): SonicRestaurantState {
    // hands のみプレイヤー別にフィルタリング
    // 自分の手札はフル表示、他プレイヤーは枚数分の "?" 配列
    const hands: Record<string, Card[]> = {};

    for (const id of state.playerIds) {
      if (id === playerId) {
        // 自分の手札はそのまま
        hands[id] = state.hands[id];
      } else {
        // 他プレイヤーは枚数分の "?" で表現
        const handCount = state.hands[id].length;
        hands[id] = Array(handCount).fill("?" as Card);
      }
    }

    return {
      ...state,
      hands,
    };
  },
};
