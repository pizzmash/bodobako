import { recording } from "./record.js";
import { buildReplay } from "./games/nyamens/replay.js";
import { run } from "./games/nyamens/film/render.js";

const [name, mode, edit] = process.argv.slice(2);
const record = recording(name);
const task = record.game === "quacks" ? import("./games/quacks/film/export.js").then(m=>m.film(name, mode, edit)) :
  record.game === "nyamens" ? run(buildReplay(record), name, mode, edit) :
  import("./games/hellapagos/film/export.js");
task.catch(e=>{ console.error(e); process.exitCode=1; });
