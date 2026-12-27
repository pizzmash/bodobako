import type { GameLogEntry } from "../../types/game.js";
import type { HyperRobotState, RobotStep } from "./types.js";

const directions = { up: "上", down: "下", left: "左", right: "右" };

function movement(playerId: string, step: RobotStep): GameLogEntry {
  return { playerId, message: `${directions[step.direction]} へ移動`, metadata: { robotColor: step.color } };
}

export function getHyperRobotLogEntries(prev: HyperRobotState, state: HyperRobotState): GameLogEntry[] {
  const entries: GameLogEntry[] = [];
  for (const bid of state.bids) {
    const before = prev.bids.find((b) => b.playerId === bid.playerId);
    if (before?.count === bid.count) continue;
    entries.push({
      playerId: bid.playerId,
      message: `${bid.count} 手${before ? "に更新" : "を宣言"}`,
    });
  }

  if (prev.phase === "bidding") {
    for (const playerId of state.confirmedBidders) {
      if (!prev.confirmedBidders.includes(playerId) && !state.bids.some((b) => b.playerId === playerId)) {
        entries.push({ playerId, message: "今回はパス" });
      }
    }
    if (state.phase === "solving") {
      const bid = state.bids[state.currentBidIndex];
      if (bid) entries.push({ playerId: bid.playerId, message: `解答開始（${bid.count} 手）` });
    } else if (state.phase === "bidding" && state.round !== prev.round && state.lastSkip && state.lastSkip !== "retry") {
      const message = state.lastSkip === "all-pass" ? "全員パス。次のターゲットへ"
        : state.lastSkip === "host" ? "目標をスキップ" : "時間切れ。次のターゲットへ";
      entries.push({ playerId: state.hostPlayerId, message, tag: "スキップ", tagColor: "#b45309" });
    }
  }

  const solver = prev.bids[prev.currentBidIndex];
  if (prev.phase === "solving" && solver) {
    const sameTurn = prev.round === state.round && state.bids[state.currentBidIndex]?.orderId === solver.orderId;
    if (sameTurn && state.moveCount > prev.moveCount) {
      // 一度に複数手届いても、記録された経路だけを新しい順に載せる。
      const received = (state.steps ?? []).slice(-(state.moveCount - prev.moveCount));
      for (const step of received.reverse()) entries.push(movement(solver.playerId, step));
    } else if (!sameTurn && state.lastFailure) {
      const failure = state.lastFailure;
      if (failure.reason === "move-limit") entries.push(movement(failure.playerId, failure.step));
      entries.push({
        playerId: failure.playerId,
        message: failure.reason === "move-limit" ? "手数切れ" : "ギブアップ",
      });
      const next = state.phase === "solving" && state.bids[state.currentBidIndex];
      if (next) {
        entries.push({ playerId: next.playerId, message: `次の解答者（${next.count} 手）` });
      } else if (state.phase === "bidding") {
        entries.push({
          playerId: failure.playerId,
          message: prev.isRetry ? "リトライも全員失敗。次のターゲットへ" : "全員失敗。再宣言（1回限り）",
          tag: prev.isRetry ? "スキップ" : "失敗",
          tagColor: prev.isRetry ? "#b45309" : "#dc2626",
        });
      }
    }
  }

  for (const playerId of state.playerIds) {
    const count = state.chips[playerId] ?? 0;
    if (count <= (prev.chips[playerId] ?? 0)) continue;
    const id = state.wonTargets[playerId]?.at(-1);
    const target = state.allTargets.find((t) => t.id === id);
    const iconIndex = target ? state.allTargets.filter((t) => t.color === target.color && t.id < target.id).length : 0;
    entries.push({
      playerId,
      message: `チップを獲得（計 ${count} 枚）`,
      tag: "獲得",
      tagColor: "#15803d",
      metadata: { targetColor: target?.color, iconIndex },
    });
  }
  return entries;
}
