import type { Chip, Face, Phase, Settings, supply } from "./table.js";

export interface Placement {
  chip: Chip;
  pos: number;
  steps: number;
  bonus: string;
  returned?: boolean;
}
export type Stop = "ストップ" | "バースト" | "満杯" | "袋切れ";
export type Rights = "D" | "E" | "DE";
export interface Seat {
  id: string;
  index: number;
  score: number;
  rubies: number;
  drop: number;
  tube: number;
  bottle: boolean;
  red: Chip[];
  pot: Placement[];
  held: Chip | null;
  bagSize: number;
  checking: number;
  startScore: number;
  origin: number;
  tails: number;
  white: number;
  limit: number;
  draws: number;
  landed: number;
  double: boolean;
  shield: number;
  protected: boolean;
  stopped: Stop | null;
  extraSafe: boolean;
  retry: "available" | "used" | "passed" | null;
  provisionalPoints: number;
  provisionalRubies: number;
  fortuneRoll: Face | null;
  dicePos: number;
  rolls: Face[];
  markRubies: number | null;
  rights: Rights | null;
  shoppingDone: boolean;
  order: Chip[];
  d: number;
  e: number;
  f: number;
  active: boolean;
  committed: boolean;
}
export interface RoundRecord {
  round: number;
  first: number;
  card: number;
  seats: Seat[];
}
export type Event = [round: number, phase: Phase, seat: number, message: string];
export interface Board {
  matchId: string;
  hostId: string;
  settings: Settings;
  first: number;
  round: number;
  phase: Phase;
  signal: number;
  card: number;
  stock: typeof supply;
  rubies: number;
  events: Event[];
  history: RoundRecord[];
}
export type BrewStep = "draw" | "place" | "retry" | "white" | "yellow" | "limit" | "blue" | "pickBlue";
export type Task =
  | {
      seat: number;
      kind:
        | "fortune"
        | "tails"
        | "neighbor"
        | "extra"
        | "pickExtra"
        | "placeExtra"
        | "roll"
        | "black"
        | "purple"
        | "buy"
        | "spend";
    }
  | { seat: number; kind: "drop"; count: number; optional: boolean }
  | { seat: number; kind: "green"; index: number };

export interface RedOrder {
  type: "reds";
  indices: number[];
  double: boolean;
}
export type Command =
  | { type: "start"; settings: Settings }
  | { type: "choose"; choice: string }
  | { type: "buy"; items: Chip[] }
  | RedOrder;
export interface Ticket {
  matchId: string;
  round: number;
  phase: Phase;
  signal: number;
  decision: number;
}
export type Move = Ticket & Command;
export interface Option {
  key: string;
  label: string;
  detail?: string;
  chip?: Chip;
  pos?: number;
}
export interface Prompt {
  kind: Task["kind"] | BrewStep | "setup" | "compare" | "signal" | "reds" | "rights";
  title: string;
  note: string;
  options: Option[];
}
export interface View {
  board: Board;
  seats: Seat[];
  ticket: Ticket | null;
  prompt: Prompt | null;
  candidates: Chip[];
  submitted: Command | null;
}

export interface PrivateSeat {
  decision: number;
  bag: Chip[];
  candidates: Chip[];
  submitted: Command | null;
  step: BrewStep | null;
  canReturn: boolean;
  freeReturn: boolean;
  wasShielded: boolean;
  owesBlueRuby: boolean;
  checkpoint: { bag: Chip[]; seat: Seat } | null;
}
export interface State {
  board: Board;
  seats: Seat[];
  hidden: PrivateSeat[];
  deck: number[];
  queue: Task[];
}
export type Random = () => number;
