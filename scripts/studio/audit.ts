import { recording } from "./record.js";
import { buildReplay } from "./games/nyamens/replay.js";
import { audit } from "./games/nyamens/film/audit.js";

const [name,mode]=process.argv.slice(2);
const record=recording(name);
const task=record.game==="quacks" ? import("./games/quacks/film/audit.js").then(m=>m.audit(name, mode === "sample")) :
  record.game==="nyamens" ? audit(buildReplay(record),name,mode) :
  import("./games/hellapagos/film/audit.js");
task.catch(error=>{console.error(error);process.exitCode=1;});
