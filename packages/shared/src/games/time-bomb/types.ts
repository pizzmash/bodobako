export type Role = "police" | "bomber" | "spy";
export type Wire = "defuse" | "boom" | "silent";

export type TimeBombMove =
  | { type: "deal"; matchId: string; includeSpy: boolean }
  | { type: "cut"; matchId: string; turn: number; targetId: string; position: number };

export interface Cut {
  turn: number;
  round: number;
  roundTurn: number;
  cutterId: string;
  targetId: string;
  /** ラウンド開始時の左端を1とする固定の位置 */
  position: number;
  wire: Wire;
}

export interface Outcome {
  reason: "爆発" | "完全解除" | "時間切れ";
  faction: Role;
  winners: string[];
}

/** そのまま全席へ送れる情報。陣営と導線の配置はここに入れない。 */
export interface Board {
  matchId: string;
  hostId: string;
  phase: "setup" | "playing" | "finished";
  includeSpy: boolean;
  round: number;
  cutsThisRound: number;
  cutterId: string | null;
  defused: number;
  history: Cut[];
  outcome: Outcome | null;
}

export interface TimeBombState {
  board: Board;
  seats: { id: string; role: Role | null; wires: { kind: Wire; cut: boolean }[] }[];
}

export interface TimeBombView {
  board: Board;
  deck: { roles: Record<Role, number>; wires: Record<Wire, number> };
  /** 未切断は本人の札も含めて null。 */
  seats: { id: string; role: Role | null; wires: (Wire | null)[] }[];
  myCounts: Record<Wire, number> | null;
}
