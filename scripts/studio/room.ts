import { runRoom } from "./core/room.js";
import { hellapagos } from "./games/hellapagos/room.js";

runRoom(hellapagos).catch(e => { console.error(e instanceof SyntaxError ? "入力の形式を確認してください" : e.message); process.exitCode = 1; });
