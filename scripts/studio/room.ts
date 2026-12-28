import { runRoom } from "./core/room.js";
import { hellapagos } from "./games/hellapagos/room.js";
import { nyamens } from "./games/nyamens/room.js";
import { quacks } from "./games/quacks/room.js";

const id = process.env.STUDIO_GAME ?? "hellapagos";
const run = id === "quacks" ? runRoom(quacks) : id === "nyamens" ? runRoom(nyamens) : id === "hellapagos" ? runRoom(hellapagos)
  : Promise.reject(Error("未対応のゲームです"));
run.catch(e => { console.error(e instanceof SyntaxError ? "入力の形式を確認してください" : e.message); process.exitCode = 1; });
