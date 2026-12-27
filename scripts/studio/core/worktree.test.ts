import { strict as assert } from "node:assert";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test, type TestContext } from "node:test";

const script = resolve("scripts/studio/link.mjs");

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "studio-link-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const main = join(dir, "元の checkout");
  const work = join(dir, "別の作業");
  const source = join(main, ".studio");
  const link = join(work, ".studio");
  mkdirSync(main);
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" });
  git(main, "init", "-q");
  copyFileSync(".gitignore", join(main, ".gitignore"));
  git(main, "add", ".gitignore");
  git(main, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture");
  git(main, "worktree", "add", "-q", "--detach", work);
  const run = (cwd = work) => spawnSync(process.execPath, [script], { cwd, encoding: "utf8" });
  return { main, work, source, link, git, run };
}

test("元の素材とリンクを Git から除外し、繰り返し実行しても同じ素材を使う", t => {
  const { main, work, source, link, git, run } = fixture(t);
  assert.notEqual(run().status, 0);
  assert.equal(lstatSync(link, { throwIfNoEntry: false }), undefined);
  mkdirSync(source);
  writeFileSync(join(source, "art.txt"), "sample");
  for (const cwd of [main, work, work]) {
    const result = run(cwd);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(git(cwd, "status", "--porcelain"), "");
  }
  assert(lstatSync(source).isDirectory());
  assert(lstatSync(link).isSymbolicLink());
  assert.equal(readFileSync(join(link, "art.txt"), "utf8"), "sample");
});

test("作業先の既存素材やリンクを置き換えず、除外がない場合も停止する", t => {
  const { source, link, work, run } = fixture(t);
  mkdirSync(source);
  mkdirSync(link);
  writeFileSync(join(link, "local.txt"), "keep");
  assert.notEqual(run().status, 0);
  assert.equal(readFileSync(join(link, "local.txt"), "utf8"), "keep");
  rmSync(link, { recursive: true });
  symlinkSync("missing", link, "dir");
  assert.notEqual(run().status, 0);
  assert.equal(readlinkSync(link), "missing");
  rmSync(link);
  writeFileSync(join(work, ".gitignore"), "!/.studio\n");
  assert.notEqual(run().status, 0);
  assert.equal(lstatSync(link, { throwIfNoEntry: false }), undefined);
});

test("Vite は通常の開発ファイルを許可し、制作データと既定の非公開ファイルを除外する", async () => {
  const { resolveConfig, isFileLoadingAllowed } = await import("vite");
  const config = await resolveConfig({ root: resolve("packages/client"), envFile: false }, "serve");
  assert(isFileLoadingAllowed(config, resolve("packages/client/src/App.tsx")));
  for (const file of [".studio/mock/record.json", ".git/config", "packages/client/.env.local"]) {
    assert.equal(isFileLoadingAllowed(config, resolve(file)), false, file);
  }
});
