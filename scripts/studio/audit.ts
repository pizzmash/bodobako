import { recording } from "./record.js";
import { buildReplay } from "./games/nyamens/replay.js";
import { audit } from "./games/nyamens/film/audit.js";
import { buildReplay as replayBomb } from "./games/time-bomb/replay.js";
import { audit as auditBomb } from "./games/time-bomb/film/audit.js";

async function main() {
  const [name, mode] = process.argv.slice(2);
  const record = recording(name);
  switch (record.game) {
    case "quacks": return import("./games/quacks/film/audit.js").then(m => m.audit(name, mode === "sample"));
    case "time-bomb": return auditBomb(replayBomb(record), name, mode);
    case "nyamens": return audit(buildReplay(record), name, mode);
    case "hellapagos": return import("./games/hellapagos/film/audit.js");
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
