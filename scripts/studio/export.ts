import * as timeBomb from "./games/time-bomb/replay.js";
import * as island from "./games/hellapagos/replay.js";
import * as workshop from "./games/nyamens/replay.js";
import * as quacks from "./games/quacks/replay.js";
import { recording } from "./record.js";

const name = process.argv[2];
const record = recording(name);
const folder = `.studio/${name}/replay`;
switch (record.game) {
  case "quacks": console.log(quacks.writeReplay(quacks.completeMatch(record), folder)); break;
  case "time-bomb": console.log(timeBomb.writeReplay(record, folder)); break;
  case "nyamens": console.log(workshop.writeReplay(record, folder)); break;
  case "hellapagos": console.log(island.writeReplay(record, folder)); break;
}
