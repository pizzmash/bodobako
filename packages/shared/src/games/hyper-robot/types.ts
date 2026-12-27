export type RobotColor = "red" | "yellow" | "green" | "blue" | "silver";
export type Direction = "up" | "down" | "left" | "right";
export type TargetColor = RobotColor | "rainbow";
export type HyperRobotPhase = "configuring" | "bidding" | "solving" | "revealing" | "finished";

export const HYPER_ROBOT_RULES = {
  maxBid: 50,
  maxWinChips: 17,
  biddingMs: 60_000,
  revealingMs: 5_000,
} as const;

export interface Position {
  row: number;
  col: number;
}

export interface TargetMark {
  id: number;
  position: Position;
  color: TargetColor;
}

export interface Bid {
  playerId: string;
  count: number;
  orderId: number; // 単調増加。タイブレーク用
}

export interface RobotStep {
  color: RobotColor;
  direction: Direction;
  from: Position;
  to: Position;
}

export interface HyperRobotState {
  phase: HyperRobotPhase;
  rightWalls: boolean[][]; // [row][col]
  bottomWalls: boolean[][]; // [row][col]
  allTargets: TargetMark[];
  robots: Record<RobotColor, Position>;
  remainingTargets: TargetMark[];
  currentTarget: TargetMark | null;
  chips: Record<string, number>;
  winChips: number;
  hostPlayerId: string;
  playerIds: string[];
  bids: Bid[];
  biddingOpen: boolean;
  round: number; // 再宣言を含む宣言開始ごとに増加。前の問題の操作を持ち越さない
  deadlineAt: number | null;
  nextOrderId: number;
  timerVersion: number;
  currentBidIndex: number;
  moveCount: number;
  steps: RobotStep[];
  robotsSnapshot: Record<RobotColor, Position>;
  targetRobotLeftTarget: boolean;
  isRetry: boolean;
  confirmedBidders: string[]; // 宣言の確定者と、未宣言でパスした人
  wonTargets: Record<string, number[]>;
  revealingTarget: TargetMark | null; // revealing フェーズで開示するターゲット
  revealingPlayer: string | null;     // revealing フェーズで獲得したプレイヤーID
  lastFailureRobots: Record<RobotColor, Position> | null;
  // 復帰前後の座標の差だけではギブアップと手数切れを区別できない。
  lastFailure: { playerId: string; reason: "give-up" }
    | { playerId: string; reason: "move-limit"; step: RobotStep }
    | null;
  lastSkip: "host" | "timeout" | "all-pass" | "retry" | null;
}

export type HyperRobotView = HyperRobotState & {
  /** 配信時点のサーバー時刻。残り時間は端末の時計のずれに依存しない。 */
  serverNow?: number;
  /** 従来版の宣言タイマーにも同じ経過時間を渡す。 */
  timerElapsedMs?: number;
};

export type HyperRobotMove = (
  | { type: "start-game"; winChips: number }
  | { type: "bid"; count: number }
  | { type: "end-bidding" }
  | { type: "skip-target" }
  | { type: "move-robot"; color: RobotColor; direction: Direction; moveCount?: number }
  | { type: "give-up" }
  | { type: "pass" }
  | { type: "confirm-bid" }
  | { type: "unconfirm-bid" }
  | { type: "next-target" }
) & { round?: number };
