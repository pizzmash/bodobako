import type { GameLogEntry } from "../../types/game.js";
import type { HellapagosKind, Resource } from "./cards.js";

export const actions = ["fish", "water", "chop", "search"] as const;
export type HellapagosAction = (typeof actions)[number];
export type HellapagosWeather = 0 | 1 | 2 | 3 | "storm";
export type HellapagosNeed = Resource | "rafts";
export type HellapagosPhase =
  | "dawn"
  | "act"
  | "rest"
  | "camp"
  | "discuss"
  | "individual"
  | "confirm"
  | "vote"
  | "crystal"
  | "tie"
  | "rescue"
  | "dusk"
  | "finished";

export interface HellapagosSeat {
  id: string;
  death: { day: number; reason: "射撃" | "水不足" | "食料不足" | "乗船不可" } | null;
  recoverDay: number | null;
}

export interface HellapagosBallot {
  candidates: number[];
  voters: number[];
  crystal: number | null;
  double: number | null;
  submitted: number[];
  revealed: Record<number, number>;
  tied: number[];
}

export interface HellapagosBoard {
  match: string;
  // 局面の切り替えで更新。同じ投票中の他人の提出では変えない。
  step: number;
  day: number;
  phase: HellapagosPhase;
  seats: HellapagosSeat[];
  leader: number;
  tomorrow: number | null;
  immune: number | null;
  skies: HellapagosWeather[];
  water: number;
  food: number;
  wood: number;
  rafts: number;
  turns: number[];
  actionResult: {
    actor: number;
    action: HellapagosAction;
    balls: number[];
    gain: number;
    built: number;
  } | null;
  extra: boolean;
  forced: HellapagosAction | null;
  interrupt:
    | { type: "shot"; by: number; target: number }
    | { type: "snake"; target: number; safe: number; offeredBy: number | null }
    | null;
  voyage: boolean;
  need: HellapagosNeed | null;
  secured: Record<Resource, number[]>;
  conceded: number[];
  round: number;
  ballot: HellapagosBallot | null;
  nominee: number | null;
  asked: boolean;
  outcome: { reason: "通常出航" | "嵐で出航" | "全滅" | "嵐で出航失敗"; escaped: number[] } | null;
  log: (GameLogEntry & { seq: number; played?: HellapagosKind })[];
}

export interface HellapagosCard {
  key: number;
  kind: HellapagosKind;
}
export interface StoredCard extends HellapagosCard {
  serial: number;
}
interface Trade {
  id: number;
  from: number;
  to: number;
  keys: number[];
  requested: number;
}
interface Peek {
  id: number;
  source: "barometer" | "light" | "scope";
  target?: number;
  cards?: HellapagosKind[];
  weather?: HellapagosWeather[];
}

export interface HellapagosState {
  board: HellapagosBoard;
  weather: HellapagosWeather[];
  deck: StoredCard[];
  discard: StoredCard[];
  hands: StoredCard[][];
  gear: StoredCard[][];
  reservations: number[][];
  trades: Trade[];
  peeks: Peek[][];
  votes: Record<number, number>;
  nextKey: number;
  drawnKey: number | null;
}

export interface HellapagosView {
  board: HellapagosBoard;
  me: number;
  remaining: number;
  discarded: number;
  counts: number[];
  equipment: HellapagosKind[][];
  hand: HellapagosCard[];
  reservations: number[];
  reserved: Record<Resource, number>;
  trades: (Omit<Trade, "keys"> & { offered: number; keys?: number[] })[];
  peeks: Peek[];
  myVote: number | null;
  drawnKey: number | null;
}

export const modes = [
  "play",
  "equip",
  "share",
  "save",
  "safeShare",
  "safeSave",
  "reserve",
  "cancel",
  "shoot",
  "offerVenom",
  "treat",
  "block",
] as const;
export type HellapagosMode = (typeof modes)[number];
export type HellapagosCommand =
  | { type: "advance" | "concede" | "help" | "acceptVenom" | "takeHit" }
  | { type: "act"; action: HellapagosAction; extra: number }
  | { type: "vote" | "decide"; target: number }
  | { type: "use"; key: number; mode: HellapagosMode; targets: number[]; action?: HellapagosAction }
  | { type: "give"; target: number; keys: number[] }
  | { type: "trade"; target: number; keys: number[]; requested: number }
  | { type: "accept"; id: number; keys: number[] }
  | { type: "dismiss" | "closePeek"; id: number };
export type HellapagosMove = { match: string; step: number } & HellapagosCommand;
