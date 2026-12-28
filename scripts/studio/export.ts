import * as island from "./games/hellapagos/replay.js";
import * as workshop from "./games/nyamens/replay.js";
import { recording } from "./record.js";

const name = process.argv[2];
const record = recording(name);
const folder = `.studio/${name}/replay`;
console.log(record.game === "nyamens" ? workshop.writeReplay(record, folder) : island.writeReplay(record, folder));
