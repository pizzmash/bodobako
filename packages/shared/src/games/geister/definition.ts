import type { GameDefinition, GameLogEntry, GameRuntime } from "../../types/game.js";
import type { GameResult } from "../../types/protocol.js";
import { geisterCpu } from "./cpu.js";

const slots = [25, 26, 27, 28, 31, 32, 33, 34];
type Color = "blue" | "red";
interface Piece {
  owner: string;
  pos: number | null;
  color: Color;
  moves: number;
  capturedAt?: Step & { ply: number };
}
interface Step { from: number; to: number }
export type Move =
  | { type: "setup"; blue: number[] }
  | ({ type: "move"; ply: number } & Step);

interface PublicState {
  order: string[];
  ready: string[];
  turn: string;
  ply: number;
  last: Step | null;
  result: GameResult | null;
  log: (GameLogEntry & { capture?: Color })[];
}

export interface State extends PublicState {
  pieces: Piece[];
  repetitions: Record<string, number>;
  mirrors: boolean[];
}

export interface View extends PublicState {
  pieces: (Omit<Piece, "color"> & { color: Color | null })[];
  mirror: boolean;
  legal: Step[];
}

const system = { random: Math.random, now: Date.now };

function square(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 36;
}

function validSetup(blue: number[]) {
  return blue.length === 4 && new Set(blue).size === 4 && blue.every(i => square(i) && i < 8);
}

function parseMove(raw: unknown): Move | null {
  if (!raw || typeof raw !== "object" || !("type" in raw)) return null;
  if (raw.type === "setup" && "blue" in raw && Array.isArray(raw.blue) && validSetup(raw.blue)) {
    return { type: "setup", blue: [...raw.blue] };
  }
  if (raw.type === "move" && "from" in raw && square(raw.from) && "to" in raw
    && (square(raw.to) || raw.to === -1) && "ply" in raw && typeof raw.ply === "number"
    && Number.isInteger(raw.ply) && raw.ply >= 0 && raw.ply < 300) {
    return { type: "move", from: raw.from, to: raw.to, ply: raw.ply };
  }
  return null;
}

function createInitialState(ids: string[], _host?: string, runtime: GameRuntime = system): State {
  const order = [...ids];
  // 席ごとに独立して向きを抽選し、相手の CPU が使う向きは配信しない。
  const mirrors = order.map(() => runtime.random() < 0.5);
  const pieces = order.flatMap((owner, seat) => {
    // 8マスから重複なく4マスを一様に選び、仮配置を作る。
    const blue = [0, 1, 2, 3];
    for (let i = 4; i < 8; i++) {
      const j = Math.floor(runtime.random() * (i + 1));
      if (j < 4) blue[j] = i;
    }
    return slots.map((cell, i): Piece => ({
      owner, pos: seat ? 35 - cell : cell, color: blue.includes(i) ? "blue" : "red", moves: 0,
    }));
  });
  return {
    order, pieces, ready: [], turn: "", ply: 0, last: null, result: null,
    log: [], repetitions: {}, mirrors,
  };
}

function legalSteps(s: State): Step[] {
  const steps: Step[] = [];
  const own = s.pieces.filter(p => p.owner === s.turn && p.pos !== null);
  const exits = s.turn === s.order[0] ? [0, 5] : [30, 35];
  for (const { pos: from, color } of own) {
    if (from === null) continue;
    for (const to of [from - 6, from + 6, from - 1, from + 1]) {
      if (square(to) && Math.abs(to % 6 - from % 6) <= 1 && !own.some(p => p.pos === to)) {
        steps.push({ from, to });
      }
    }
    if (color === "blue" && exits.includes(from)) steps.push({ from, to: -1 });
  }
  return steps;
}

function validateMove(s: State, move: Move, id: string) {
  if (s.result || !s.order.includes(id)) return false;
  if (move.type === "setup") return !s.ready.includes(id) && validSetup(move.blue);
  return move.type === "move" && s.turn === id && move.ply === s.ply
    && legalSteps(s).some(step => step.from === move.from && step.to === move.to);
}

function coordinate(pos: number) {
  return "ABCDEF"[pos % 6] + (1 + Math.floor(pos / 6));
}

function applyMove(state: State, move: Move, id: string): State {
  const s = { ...state };
  if (move.type === "setup") {
    s.pieces = s.pieces.map((p, i) => p.owner !== id ? p :
      { ...p, color: move.blue.includes(i % 8) ? "blue" : "red" });
    s.ready = [...s.ready, id];
    if (s.ready.length < 2) return s;
    s.turn = s.order[0];
  } else {
    const { from, to } = move;
    const playerId = s.turn;
    const other = s.order.find(p => p !== playerId)!;
    const capture = s.pieces.find(p => p.pos === to)?.color ?? null;
    s.pieces = s.pieces.map(p => {
      if (p.pos === from) return { ...p, pos: to, moves: p.moves + 1 };
      if (p.pos === to) return { ...p, pos: null, capturedAt: { from, to, ply: s.ply + 1 } };
      return p;
    });
    s.last = { from, to };
    s.ply++;
    const message = to === -1 ? coordinate(from) + " から脱出" :
      coordinate(from) + " → " + coordinate(to) + (capture ? (capture === "blue" ? "　青を捕獲" : "　赤を捕獲") : "");
    s.log = [{ playerId, message, ...(capture && { capture }) }, ...s.log].slice(0, 50);
    s.turn = other;
    if (to === -1) {
      s.result = { ranking: [playerId, other], reason: "青のおばけが脱出しました" };
    } else if (capture && !s.pieces.some(p => p.owner === other && p.color === capture && p.pos !== null)) {
      s.result = capture === "blue"
        ? { ranking: [playerId, other], reason: "青のおばけ4体の捕獲" }
        : { ranking: [other, playerId], reason: "赤のおばけ4体を取らせて勝利" };
    }
    if (capture) s.repetitions = {};
  }
  // 駒の配列順は固定。識別番号ごとの位置と手番が一致した局面だけを数える。
  if (!s.result) {
    const key = [s.order.indexOf(s.turn), ...s.pieces.map(p => p.pos)].join(",");
    const count = (s.repetitions[key] ?? 0) + 1;
    s.repetitions = { ...s.repetitions, [key]: count };
    if (count >= 4) s.result = { ranking: null, reason: "同じ局面が4回現れました" };
    else if (s.ply >= 300) s.result = { ranking: null, reason: "300手に達しました" };
  }
  if (s.result) s.turn = "";
  return s;
}

export const geisterDefinition: GameDefinition<State, Move, View> = {
  id: "geister",
  name: "ガイスター",
  description: "相手のおばけの色を読み、青を逃がすか、赤を取らせよう。",
  minPlayers: 2, maxPlayers: 2,
  createInitialState, parseMove, validateMove, applyMove,
  cpu: geisterCpu,
  getStatus: s => s.result ? "finished" : "playing",
  getRanking: s => s.result?.ranking ?? null,
  getResult: s => s.result ?? { ranking: null, reason: "" },
  getCurrentPlayerId: s => s.turn,
  getPlayerView(s, id) {
    const { order, ready, turn, ply, last, result, log } = s;
    return {
      order, ready, turn, ply, last, result, log,
      pieces: s.pieces.map(p => ({
        ...p, color: p.owner === id || p.pos === null || result ? p.color : null,
      })),
      mirror: s.mirrors[order.indexOf(id)] ?? false,
      legal: id && id === turn ? legalSteps(s) : [],
    };
  },
  getLogHistory: s => s.log,
  getLogEntries: (prev, next) => next.log.slice(0, Math.max(0, next.ply - prev.ply)),
};
