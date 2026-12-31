import type { RecordFile as TimeBomb } from "./games/time-bomb/match.js";
import { readFileSync } from "node:fs";
import type { RecordFile as Hellapagos } from "./games/hellapagos/match.js";
import type { RecordFile as Nyamens } from "./games/nyamens/match.js";
import type { RecordFile as Quacks } from "./games/quacks/match.js";

export function recording(name: string): Hellapagos | Nyamens | Quacks | TimeBomb {
  if (!name || !/^[\w-]+$/.test(name)) throw Error("収録名を指定してください");
  const record = JSON.parse(readFileSync(".studio/" + name + "/record.json", "utf8"));
  if (record.game !== "hellapagos" && record.game !== "nyamens" && record.game !== "quacks" && record.game !== "time-bomb") throw Error("未対応の記録です");
  return record;
}
