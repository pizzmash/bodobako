import type { RoomGame } from "../../core/room.js";
import { createRecord, Match, verify, type RecordFile } from "./match.js";
import { packet } from "./packet.js";

export const nyamens: RoomGame<RecordFile, Match> = {
  create: (cast, version, model, effort) => new Match(createRecord(cast, version, model, effort)),
  verify, packet,
  status: m => ({ phase: m.state.phase, stock: m.state.drawPile.length }),
};
