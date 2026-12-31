import { recording } from "./record.js";
import { buildReplay } from "./games/nyamens/replay.js";
import { thumbnail } from "./games/nyamens/film/thumbnail.js";
import { buildReplay as replayBomb } from "./games/time-bomb/replay.js";
import { thumbnail as bombCover } from "./games/time-bomb/film/thumbnail.js";

async function main() {
  const name=process.argv[2];
  const record=recording(name);
  switch (record.game) {
    case "quacks": return import("./games/quacks/film/watch.js").then(m => m.thumbnail(".studio/" + name));
    case "time-bomb": return bombCover(replayBomb(record),".studio/"+name);
    case "nyamens": return thumbnail(buildReplay(record),".studio/"+name);
    case "hellapagos": return import("./games/hellapagos/film/thumbnail.js");
  }
}
main().catch(e=>{ console.error(e); process.exitCode=1; });
