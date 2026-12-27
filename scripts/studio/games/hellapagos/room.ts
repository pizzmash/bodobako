import type { RoomGame } from "../../core/room.js";
import { createRecord, Match, verify, type RecordFile } from "./match.js";
import { packet } from "./packet.js";

export const hellapagos: RoomGame<RecordFile, Match> = {
  create: (cast, version, model, effort) => new Match(createRecord(cast, version, model, effort)),
  verify,
  packet,
  status(match) {
    const { day, phase, seats } = match.state.board;
    return { day, phase, active: seats.filter(p => !p.death).length };
  },
};
