import { timeBomb } from "./games/time-bomb/room.js";
import { runRoom } from "./core/room.js";
import { hellapagos } from "./games/hellapagos/room.js";
import { nyamens } from "./games/nyamens/room.js";
import { quacks } from "./games/quacks/room.js";

const id = process.env.STUDIO_GAME ?? "hellapagos";
async function start() {
  switch (id) {
    case "quacks": return runRoom(quacks);
    case "time-bomb": return runRoom(timeBomb);
    case "nyamens": return runRoom(nyamens);
    case "hellapagos": return runRoom(hellapagos);
    default: throw Error("未対応のゲームです");
  }
}

start().catch(e => { console.error(e instanceof SyntaxError ? "入力の形式を確認してください" : e.message); process.exitCode = 1; });
