import type { GameDefinition, GameRuntime } from "../../types/game.js";
import { generateRandomBoard } from "./board.js";
import { getHyperRobotLogEntries } from "./log.js";
import {
  getWinChips,
  isTargetAchieved,
  placeRobotsRandomly,
  simulateRobotMove,
  sortBids,
} from "./logic.js";
import { HYPER_ROBOT_RULES as RULES } from "./types.js";
import type {
  Direction, HyperRobotMove, HyperRobotState, HyperRobotView, RobotColor, TargetMark,
} from "./types.js";

const ROBOT_COLORS: RobotColor[] = ["red", "yellow", "green", "blue", "silver"];
const DIRECTIONS: Direction[] = ["up", "down", "left", "right"];

function shuffleTargets(targets: TargetMark[], random = Math.random, previousId?: number): TargetMark[] {
  const deck = [...targets];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  // 一周した直後に同じ目標をもう一度引かない。
  if (deck.length > 1 && deck[0].id === previousId) {
    const j = 1 + Math.floor(random() * (deck.length - 1));
    [deck[0], deck[j]] = [deck[j], deck[0]];
  }
  return deck;
}

// 目標を最初から占有しているときは、離れてから戻る必要がある。
function hasLeftTarget(state: HyperRobotState): boolean {
  return !state.currentTarget || !isTargetAchieved(state.robots, state.currentTarget, true);
}

function startSolving(state: HyperRobotState): HyperRobotState {
  return {
    ...state,
    phase: "solving",
    biddingOpen: false,
    deadlineAt: null,
    currentBidIndex: 0,
    moveCount: 0,
    steps: [],
    // 移動は常に新しい座標・配置を作るので、開始時の配置をそのまま保持できる。
    robotsSnapshot: state.robots,
    targetRobotLeftTarget: hasLeftTarget(state),
    confirmedBidders: [],
    lastFailureRobots: null,
    lastFailure: null,
  };
}

function advanceTarget(
  state: HyperRobotState,
  runtime?: GameRuntime,
  lastSkip: HyperRobotState["lastSkip"] = null,
): HyperRobotState {
  const [currentTarget, ...remainingTargets] = state.remainingTargets.length
    ? state.remainingTargets
    : shuffleTargets(state.allTargets, runtime?.random, state.currentTarget?.id);
  return {
    ...state,
    remainingTargets,
    currentTarget,
    targetRobotLeftTarget: hasLeftTarget({ ...state, currentTarget }),
    phase: "bidding",
    round: (state.round ?? 0) + 1,
    bids: [],
    biddingOpen: true,
    deadlineAt: null,
    timerVersion: 0,
    currentBidIndex: 0,
    moveCount: 0,
    steps: [],
    isRetry: false,
    confirmedBidders: [],
    revealingTarget: null,
    revealingPlayer: null,
    lastFailureRobots: lastSkip === "retry" ? state.lastFailureRobots : null,
    lastFailure: lastSkip === "retry" ? state.lastFailure : null,
    lastSkip,
  };
}

function nextSolver(
  state: HyperRobotState, failure: NonNullable<HyperRobotState["lastFailure"]>, runtime?: GameRuntime,
): HyperRobotState {
  const restored = {
    ...state,
    moveCount: 0,
    steps: [],
    robots: state.robotsSnapshot,
    lastFailureRobots: state.robots,
    lastFailure: failure,
  };
  restored.targetRobotLeftTarget = hasLeftTarget(restored);

  const nextIndex = state.currentBidIndex + 1;
  if (nextIndex < state.bids.length) {
    return { ...restored, currentBidIndex: nextIndex };
  }
  if (state.isRetry) return advanceTarget(restored, runtime, "retry");

  // 同じ問題で一度だけ再宣言。宣言ゼロでも直ちに計時する。
  return {
    ...restored,
    phase: "bidding",
    round: (state.round ?? 0) + 1,
    bids: [],
    biddingOpen: true,
    currentBidIndex: 0,
    isRetry: true,
    timerVersion: state.timerVersion + 1,
    deadlineAt: (runtime?.now() ?? Date.now()) + RULES.biddingMs,
    confirmedBidders: [],
    lastSkip: null,
  };
}

function isCount(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max;
}

function parseMove(raw: unknown): HyperRobotMove | null {
  if (typeof raw !== "object" || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (m.round !== undefined && (typeof m.round !== "number" || !Number.isSafeInteger(m.round) || m.round < 0)) return null;
  const round = m.round === undefined ? {} : { round: m.round };

  switch (m.type) {
    case "start-game":
      return isCount(m.winChips, RULES.maxWinChips) ? { ...round, type: m.type, winChips: m.winChips } : null;
    case "bid":
      return isCount(m.count, RULES.maxBid) ? { ...round, type: m.type, count: m.count } : null;
    case "move-robot": {
      if (!ROBOT_COLORS.includes(m.color as RobotColor) || !DIRECTIONS.includes(m.direction as Direction)) return null;
      if (m.moveCount !== undefined && (typeof m.moveCount !== "number" || !Number.isInteger(m.moveCount) || m.moveCount < 0)) return null;
      return {
        ...round,
        type: m.type,
        color: m.color as RobotColor,
        direction: m.direction as Direction,
        ...(m.moveCount === undefined ? {} : { moveCount: m.moveCount }),
      };
    }
    case "end-bidding":
    case "skip-target":
    case "give-up":
    case "pass":
    case "confirm-bid":
    case "unconfirm-bid":
    case "next-target":
      return { ...round, type: m.type };
    default:
      return null;
  }
}

function robotStep(state: HyperRobotState, color: RobotColor, direction: Direction) {
  const from = state.robots[color];
  const to = simulateRobotMove(state.robots, state.rightWalls, state.bottomWalls, color, direction);
  if (from.row === to.row && from.col === to.col) return null;
  return { color, direction, from, to };
}

export const hyperRobotDefinition: GameDefinition<HyperRobotState, HyperRobotMove, HyperRobotView> = {
  id: "hyper-robot",
  name: "ハイパーロボット",
  description: "壁にぶつかるまでスライド移動！最少手数でロボットをゴールへ導け！",
  minPlayers: 2,
  maxPlayers: null,

  createInitialState(playerIds, hostId, runtime) {
    const { rightWalls, bottomWalls, targets } = generateRandomBoard(runtime?.random);
    const shuffledTargets = shuffleTargets(targets, runtime?.random);
    const robots = placeRobotsRandomly(shuffledTargets, runtime?.random);
    return {
      phase: "configuring",
      rightWalls,
      bottomWalls,
      allTargets: shuffledTargets,
      robots,
      remainingTargets: shuffledTargets,
      currentTarget: null,
      chips: Object.fromEntries(playerIds.map((id) => [id, 0])),
      winChips: getWinChips(playerIds.length),
      hostPlayerId: hostId ?? playerIds[0] ?? "",
      playerIds,
      bids: [],
      biddingOpen: false,
      round: 0,
      deadlineAt: null,
      nextOrderId: 0,
      timerVersion: 0,
      currentBidIndex: 0,
      moveCount: 0,
      steps: [],
      robotsSnapshot: robots,
      targetRobotLeftTarget: false,
      isRetry: false,
      confirmedBidders: [],
      wonTargets: {},
      revealingTarget: null,
      revealingPlayer: null,
      lastFailureRobots: null,
      lastFailure: null,
      lastSkip: null,
    };
  },

  restoreState(state, runtime) {
    if (state.deadlineAt !== undefined) return state;
    // 開始時刻のある旧ルームでは、休眠中に経過した時間も引き継ぐ。
    const { timerStartedAt, ...saved } = state as HyperRobotState & { timerStartedAt?: number };
    const timedBidding = state.phase === "bidding" && (state.bids.length > 0 || state.isRetry);
    const now = runtime?.now() ?? Date.now();
    return {
      ...saved,
      deadlineAt: timedBidding ? (timerStartedAt ?? now) + RULES.biddingMs
        : state.phase === "revealing" ? now + RULES.revealingMs : null,
      round: state.currentTarget ? 1 : 0,
      steps: [],
      lastFailure: null,
      lastSkip: null,
      targetRobotLeftTarget: hasLeftTarget(state),
    };
  },

  getPlayerView(state, _playerId, runtime) {
    // 残数と盤面の記号は公開するが、次の出題順は公開しない。
    const now = runtime?.now() ?? Date.now();
    return {
      ...state,
      allTargets: [...state.allTargets].sort((a, b) => a.id - b.id),
      remainingTargets: [...state.remainingTargets].sort((a, b) => a.id - b.id),
      ...(state.deadlineAt != null && { serverNow: now }),
      ...(state.phase === "bidding" && state.deadlineAt != null && {
        timerElapsedMs: Math.max(0, now + RULES.biddingMs - state.deadlineAt),
      }),
    };
  },

  getTimer(state) {
    if (state.deadlineAt == null) return null;
    if (state.phase === "bidding") return { at: state.deadlineAt, move: { type: "end-bidding" } };
    if (state.phase === "revealing") return { at: state.deadlineAt, move: { type: "next-target" } };
    return null;
  },

  parseMove,

  validateMove(state, move, playerId) {
    if (!state.playerIds.includes(playerId)) return false;
    if (move.round !== undefined && move.round !== state.round) return false;
    const bidding = state.phase === "bidding" && state.biddingOpen;
    const confirmed = state.confirmedBidders.includes(playerId);
    const isSolver = state.phase === "solving" && state.bids[state.currentBidIndex]?.playerId === playerId;

    switch (move.type) {
      case "start-game":
        return state.phase === "configuring" && playerId === state.hostPlayerId && isCount(move.winChips, RULES.maxWinChips);
      case "bid": {
        if (!bidding || confirmed || !isCount(move.count, RULES.maxBid)) return false;
        const existing = state.bids.find((b) => b.playerId === playerId);
        return !existing || move.count < existing.count;
      }
      case "end-bidding":
        return false; // サーバーのタイマー専用
      case "skip-target":
        return bidding && !state.bids.length && playerId === state.hostPlayerId;
      case "pass":
        return bidding && !confirmed && !state.bids.some((bid) => bid.playerId === playerId);
      case "confirm-bid":
        return bidding && !confirmed && state.bids.some((bid) => bid.playerId === playerId);
      case "unconfirm-bid":
        return bidding && confirmed;
      case "next-target":
        return state.phase === "revealing";
      case "move-robot":
        return isSolver && (move.moveCount === undefined || move.moveCount === state.moveCount)
          && robotStep(state, move.color, move.direction) !== null;
      case "give-up":
        return isSolver;
    }
  },

  applyMove(state, move, playerId, runtime) {
    switch (move.type) {
      case "start-game":
        return advanceTarget({ ...state, winChips: move.winChips }, runtime);
      case "bid": {
        const others = state.bids.filter((b) => b.playerId !== playerId);
        const bid = { playerId, count: move.count, orderId: state.nextOrderId };
        const newMinimum = move.count < (state.bids[0]?.count ?? Infinity);
        return {
          ...state,
          bids: sortBids([...others, bid], state.chips),
          nextOrderId: state.nextOrderId + 1,
          timerVersion: state.timerVersion + (newMinimum ? 1 : 0),
          deadlineAt: newMinimum ? (runtime?.now() ?? Date.now()) + RULES.biddingMs : state.deadlineAt,
          confirmedBidders: state.confirmedBidders.filter((id) => id !== playerId),
        };
      }
      case "end-bidding":
        return state.bids.length ? startSolving(state) : advanceTarget(state, runtime, "timeout");
      case "skip-target":
        return advanceTarget(state, runtime, "host");
      case "pass":
      case "confirm-bid": {
        const confirmedBidders = [...state.confirmedBidders, playerId];
        if (!state.playerIds.every((id) => confirmedBidders.includes(id))) return { ...state, confirmedBidders };
        return state.bids.length ? startSolving(state) : advanceTarget(state, runtime, "all-pass");
      }
      case "unconfirm-bid":
        return { ...state, confirmedBidders: state.confirmedBidders.filter((id) => id !== playerId) };
      case "move-robot": {
        const step = robotStep(state, move.color, move.direction);
        if (!step) return state;
        const target = state.currentTarget;
        const robots = { ...state.robots, [step.color]: step.to };
        const moved = {
          ...state,
          robots,
          moveCount: state.moveCount + 1,
          steps: [...(state.steps ?? []), step],
          targetRobotLeftTarget: state.targetRobotLeftTarget || hasLeftTarget({ ...state, robots }),
        };
        if (target && isTargetAchieved(robots, target, moved.targetRobotLeftTarget)) {
          const total = (state.chips[playerId] ?? 0) + 1;
          const success = {
            ...moved,
            chips: { ...state.chips, [playerId]: total },
            wonTargets: { ...state.wonTargets, [playerId]: [...(state.wonTargets[playerId] ?? []), target.id] },
          };
          if (total >= state.winChips) return { ...success, phase: "finished", deadlineAt: null };
          return {
            ...success,
            phase: "revealing",
            revealingTarget: target,
            revealingPlayer: playerId,
            deadlineAt: (runtime?.now() ?? Date.now()) + RULES.revealingMs,
          };
        }
        return moved.moveCount >= state.bids[state.currentBidIndex].count
          ? nextSolver(moved, { playerId, reason: "move-limit", step }, runtime)
          : moved;
      }
      case "give-up":
        return nextSolver(state, { playerId, reason: "give-up" }, runtime);
      case "next-target":
        return advanceTarget(state, runtime);
    }
  },

  getCurrentPlayerId(state) {
    if (state.phase === "configuring") return state.hostPlayerId;
    if (state.phase === "solving") return state.bids[state.currentBidIndex]?.playerId ?? "";
    return "";
  },

  getStatus: (state) => state.phase === "finished" ? "finished" : "playing",

  getRanking(state) {
    if (state.phase !== "finished") return null;
    const sorted = [...state.playerIds].sort((a, b) => state.chips[b] - state.chips[a]);
    // 2位以下の同点は先取したプレイヤーの勝利に影響しない。
    return state.chips[sorted[0]] === state.chips[sorted[1]] ? null : sorted;
  },

  getLogEntries: getHyperRobotLogEntries,
};
