import type { RoomGame } from "../../core/room.js";
import { createRecord, Match, verify, type RecordFile } from "./match.js";
import { packet } from "./packet.js";

export const timeBomb: RoomGame<RecordFile, Match> = {
  create: (cast, version, model, effort) => new Match(createRecord(cast, version, model, effort)),
  verify, packet,
  status: m => ({ round: m.state.board.round, cuts: m.state.board.history.length }),
};
