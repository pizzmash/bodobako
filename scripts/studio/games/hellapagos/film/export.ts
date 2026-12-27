import { readFileSync } from "node:fs";
import { buildReplay, readRecord } from "../replay.js";
import { render } from "./render.js";

const [name, mode, edit = "edit.json"] = process.argv.slice(2);
const replay = buildReplay(readRecord(name));
if (mode && !["prepare", "mix", "render"].includes(mode)) throw Error("prepare | mix | render");
const folder = ".studio/" + name;
render(replay, JSON.parse(readFileSync(folder + "/" + edit, "utf8")), folder + "/film",
  mode as "prepare" | "render" | "mix").catch(error => { console.error(error); process.exitCode = 1; });
