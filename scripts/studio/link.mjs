// 収録に使う Worktree でだけ明示的に実行する。既存データは移動・上書きしない。
import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync, readlinkSync, symlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).replace(/\r?\n$/, "");
}

function linkStudio() {
  const root = git(process.cwd(), "rev-parse", "--show-toplevel");
  const common = git(root, "rev-parse", "--path-format=absolute", "--git-common-dir");
  const main = dirname(common);
  if (common !== join(main, ".git") || git(main, "rev-parse", "--show-toplevel") !== main)
    throw Error("通常の .git ディレクトリを持つ元のチェックアウトが必要です。");

  const source = join(main, ".studio");
  const link = join(root, ".studio");
  if (!lstatSync(source, { throwIfNoEntry: false })?.isDirectory())
    throw Error(`元のチェックアウトに素材の保管先がありません。実体のディレクトリを用意してください。\n${source}`);
  for (const cwd of new Set([main, root])) {
    const ignored = spawnSync("git", ["check-ignore", "-q", "--", ".studio"], { cwd });
    if (ignored.status !== 0 || git(cwd, "ls-files", "--", ".studio"))
      throw Error(`${cwd} の .studio が Git 管理外か確認してください。`);
  }

  if (root === main) return source;
  const existing = lstatSync(link, { throwIfNoEntry: false });
  if (existing) {
    if (existing.isSymbolicLink() && resolve(root, readlinkSync(link)) === source) return source;
    throw Error(`${link} が既にあります。上書きせずに終了します。`);
  }
  symlinkSync(source, link, "dir");
  return source;
}

try {
  console.log("制作データの参照先", linkStudio());
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
