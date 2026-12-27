import { readRecord, writeReplay } from "./games/hellapagos/replay.js";

const name = process.argv[2];
console.log(writeReplay(readRecord(name), `.studio/${name}/replay`));
