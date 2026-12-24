import { existsSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getAllGames, isGameId } from "../packages/shared/src/games/index.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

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
      (g) => `| [${g.name}](docs/games/${g.id}.md) | ${formatPlayers(g.minPlayers, g.maxPlayers)} | ${g.description} |`
    ),
  ];
  return lines.join("\n");
}

function checkDocs() {
  const errors: string[] = [];
  // shared と client の登録を両方忘れた場合も検出する。
  for (const path of globSync("packages/shared/src/games/*/definition.ts", { cwd: root })) {
    if (!isGameId(basename(dirname(path)))) errors.push(`${path} が shared のゲーム一覧に未登録です`);
  }
  for (const game of getAllGames()) {
    const path = `docs/games/${game.id}.md`;
    const spec = resolve(root, path);
    if (!existsSync(spec)) {
      errors.push(`${path} に仕様を追加してください`);
      continue;
    }
    const lines = readFileSync(spec, "utf8").split(/\r?\n/);
    const players = formatPlayers(game.minPlayers, game.maxPlayers);
    if (lines[0] !== `# ${game.name}` || !lines.some(line => line.startsWith(`${players}。`))) {
      errors.push(`${path} の見出しと人数を「${game.name}」「${players}。」に合わせてください`);
    }
    for (const heading of ["進行と操作", "公開範囲", "終了と順位", "受け入れ確認"]) {
      if (!lines.includes(`## ${heading}`)) errors.push(`${path} で「${heading}」が不足しています`);
    }
  }
  // 相対リンク先のファイルやディレクトリの移動を検出。外部サイトと見出しは対象外。
  for (const path of globSync(["*.md", "docs/**/*.md", "packages/*/AGENTS.md"], { cwd: root })) {
    const doc = resolve(root, path);
    for (const [, target] of readFileSync(doc, "utf8").matchAll(/\]\(([^\s)#]+)(?:#[^)]*)?\)/g)) {
      if (/^\w+:/.test(target)) continue;
      if (!existsSync(resolve(dirname(doc), target))) errors.push(`${path} のリンク切れ: ${target}`);
    }
  }
  return errors;
}

const filePath = resolve(root, "README.md");
const content = readFileSync(filePath, "utf8");
const start = content.indexOf(START);
const end = content.indexOf(END);
if (start < 0 || end < start || content.lastIndexOf(START) !== start || content.lastIndexOf(END) !== end) {
  throw new Error("README.md に GAMES:START / END の組が1つ必要です");
}

const updated = content.slice(0, start + START.length) + "\n" + generateTable() + "\n" + content.slice(end);
if (process.argv.includes("--check")) {
  const errors = checkDocs();
  if (content !== updated) errors.push("ゲーム一覧が古くなっています。npm run update-readme を実行してください");
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  }
} else if (content !== updated) {
  writeFileSync(filePath, updated);
}
