import * as island from "./games/hellapagos/replay.js";
import * as workshop from "./games/nyamens/replay.js";
import * as quacks from "./games/quacks/replay.js";
import { recording } from "./record.js";

const name = process.argv[2];
const record = recording(name);
const folder = `.studio/${name}/replay`;
const path = record.game === "quacks" ? quacks.writeReplay(quacks.completeMatch(record), folder)
  : record.game === "nyamens" ? workshop.writeReplay(record, folder) : island.writeReplay(record, folder);
console.log(path);
