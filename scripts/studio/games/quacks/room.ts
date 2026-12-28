import type { RoomGame } from "../../core/room.js";
import { createRecord, Match, verify, type RecordFile } from "./match.js";
import { packet } from "./packet.js";

export const quacks: RoomGame<RecordFile, Match> = {
  create: (cast, version, model, effort) => new Match(createRecord(cast, version, model, effort)),
  verify,
  packet,
  status(m) {
    const { round, phase, signal } = m.state.board;
    return { round, phase, signal, moves: m.positions.length - 1 };
  },
};
