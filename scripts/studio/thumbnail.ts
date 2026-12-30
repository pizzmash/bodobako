import { recording } from "./record.js";
import { buildReplay } from "./games/nyamens/replay.js";
import { thumbnail } from "./games/nyamens/film/thumbnail.js";

const name=process.argv[2];
const record=recording(name);
const task=record.game==="quacks" ? import("./games/quacks/film/watch.js").then(m=>m.thumbnail(".studio/"+name)):
  record.game==="nyamens" ? thumbnail(buildReplay(record),".studio/"+name):
  import("./games/hellapagos/film/thumbnail.js");
task.catch(e=>{console.error(e);process.exitCode=1;});
