import { readFileSync, writeFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { getAllGames } from "../packages/shared/src/games/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const START = "<!-- GAMES:START -->";
const END = "<!-- GAMES:END -->";

function formatPlayers(min: number, max: number | null): string {
  if (max === null) return `${min}人以上`;
  if (min === max) return `${min}人`;
  return `${min}〜${max}人`;
}

function generateTable(): string {
  const games = getAllGames();
  const lines = [
    "| ゲーム | 人数 | 概要 |",
    "|--------|------|------|",
    ...games.map(
      (g) => `| ${g.name} | ${formatPlayers(g.minPlayers, g.maxPlayers)} | ${g.description} |`
    ),
  ];
  return lines.join("\n");
}

const filePath = resolve(__dirname, "..", "README.md");
const content = readFileSync(filePath, "utf8");
const start = content.indexOf(START);
const end = content.indexOf(END);
if (start < 0 || end < start || content.lastIndexOf(START) !== start || content.lastIndexOf(END) !== end) {
  throw new Error("README.md に GAMES:START / END の組が1つ必要です");
}

const updated = content.slice(0, start + START.length) + "\n" + generateTable() + "\n" + content.slice(end);
if (process.argv.includes("--check")) {
  if (content !== updated) throw new Error("ゲーム一覧が古くなっています。npm run update-readme を実行してください");
} else if (content !== updated) {
  writeFileSync(filePath, updated);
}
