import { recording } from "./record.js";
import { buildReplay } from "./games/nyamens/replay.js";
import { run } from "./games/nyamens/film/render.js";
import { buildReplay as replayBomb } from "./games/time-bomb/replay.js";
import { run as filmBomb } from "./games/time-bomb/film/render.js";

async function main() {
  const [name, mode, edit] = process.argv.slice(2);
  const record = recording(name);
  switch (record.game) {
    case "quacks": return import("./games/quacks/film/export.js").then(m => m.film(name, mode, edit));
    case "time-bomb": return filmBomb(replayBomb(record), name, mode, edit);
    case "nyamens": return run(buildReplay(record), name, mode, edit);
    case "hellapagos": return import("./games/hellapagos/film/export.js");
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
