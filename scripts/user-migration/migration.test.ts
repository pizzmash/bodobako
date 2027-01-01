import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { createCanvas } from "@napi-rs/canvas";
import { Miniflare } from "miniflare";
import { unstable_splitSqlQuery } from "wrangler";
import type { RequestApi } from "./common.js";
import { mockR2, objects } from "./fixture.js";
import { buildPlan, migrations } from "./plan.js";
import { backup, checkSource, openBase, openSnapshot } from "./snapshot.js";
import { localQuery, remoteQuery, transfer, verify, type Query } from "./target.js";

function directory(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "bodobako-snapshot-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

async function snapshot(t: TestContext, data = objects()) {
  const path = join(directory(t), "snapshot.sqlite");
  await backup(mockR2(data), path);
  const source = openSnapshot(path);
  t.after(() => source.db.close());
  return source;
}

async function database(t: TestContext) {
  const mf = new Miniflare({ modules: true, script: "", cf: false, d1Databases: ["DB"] });
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  await db.prepare("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT UNIQUE)").run();
  for (const name of migrations) {
    const sql = readFileSync(new URL(`../../packages/worker/migrations/${name}`, import.meta.url), "utf8");
    const statements = unstable_splitSqlQuery(sql).map(s => db.prepare(s));
    await db.batch([...statements, db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(name)]);
  }
  return localQuery(db);
}

async function planFor(t: TestContext, data = objects(), resize = false) {
  const plan = await buildPlan(await snapshot(t, data), resize);
  t.after(() => plan.db.close());
  return plan;
}

test("複数ページのバックアップは非公開。再取得時は変更分だけ読み、元のファイルを変更しない", async t => {
  const root = directory(t);
  const path = join(root, "base.sqlite");
  const data = objects();
  const api = mockR2(data);
  assert.deepEqual(await backup(api, path), { objects: data.size, reused: 0 });
  assert.equal(statSync(path).mode & 0o777, 0o600);
  await assert.rejects(backup(api, path), /EEXIST/);
  const source = openSnapshot(path);
  t.after(() => source.db.close());
  await checkSource(api, source.db);
  const key = "users/a/profile.json";
  data.set(key, Buffer.from(data.get(key)!.toString().replace("テスト", "テスト後")));
  await assert.rejects(checkSource(api, source.db), /変更/);
  const next = join(root, "frozen.sqlite");
  assert.deepEqual(await backup(api, next, source), { objects: data.size, reused: data.size - 1 });
  const frozen = openSnapshot(next);
  t.after(() => frozen.db.close());
  assert.notEqual(source.sha256, frozen.sha256);
  await checkSource(api, frozen.db);
  data.delete("users/a/avatar");
  await assert.rejects(checkSource(api, frozen.db), /変更/);
});

test("R2 の最終ページでは result_info の省略と明示的な終了だけを許可する", async t => {
  const root = directory(t);
  const data = new Map([["test", Buffer.from("test")]]);
  const api = mockR2(data);
  const page = (info: object | undefined): RequestApi => async route => {
    const response = await api(route);
    if (route.includes("/objects/")) return response;
    assert.ok(route.endsWith("?per_page=1000"));
    return Response.json({ ...await response.json(), result_info: info });
  };
  for (const info of [undefined, { is_truncated: false }]) {
    assert.equal((await backup(page(info), join(root, String(!!info)))).objects, 1);
  }
  await assert.rejects(backup(page({ cursor: "next" }), join(root, "missing")), /一覧/);
});

test("圧縮で変化する ETag は単一パートの本文と一覧の照合が必要", async t => {
  const root = directory(t);
  const tag = "098f6bcd4621d373cade4e832627b4f6"; // MD5("test")
  const api = (etag: string, body: string): RequestApi => async route => {
    if (route.includes("/objects/")) return new Response(body, { headers: { ETag: etag } });
    return Response.json({ success: true, result: [{ key: "a", size: 4, etag: tag, last_modified: "2027-01-01" }] });
  };
  for (const etag of [`W/"${tag}"`, `"${tag}-gzip"`, `W/"${tag}-gzip"`]) {
    assert.equal((await backup(api(etag, "test"), join(directory(t), "ok"))).objects, 1);
  }
  await assert.rejects(backup(api(`W/"${tag}"`, "diff"), join(root, "wrong")), /変更/);
  await assert.rejects(backup(api('"different"', "test"), join(root, "wrong-tag")), /変更/);
});

test("取得中の更新と不完全なページ送りは停止し、未完のファイルは使わない", async t => {
  const root = directory(t);
  const data = objects();
  const api = mockR2(data);
  const changing: RequestApi = async path => {
    const result = await api(path);
    if (path.endsWith("avatar")) data.set("new", Buffer.from("new"));
    return result;
  };
  const path = join(root, "incomplete.sqlite");
  await assert.rejects(backup(changing, path), /変更/);
  assert.throws(() => openSnapshot(path), /未完了/);
  await assert.rejects(backup(async () => Response.json({
    success: true, result: [], result_info: { is_truncated: true },
  }), join(root, "partial.sqlite")), /ページ/);
});

test("途中で通信に失敗した予備取得は --base 専用。変更・削除・追加を反映して確定する", async t => {
  const root = directory(t);
  const data = objects();
  const api = mockR2(data);
  const path = join(root, "partial.sqlite");
  let gets = 0;
  await assert.rejects(backup(async route => {
    if (route.includes("/objects/") && ++gets === 8) throw new Error("offline");
    return api(route);
  }, path), /offline/);
  assert.throws(() => openSnapshot(path), /未完了/);
  const previous = openBase(path);
  t.after(() => previous.db.close());
  const profile = "users/a/profile.json";
  const old = JSON.parse(data.get(profile)!.toString());
  data.set(profile, Buffer.from(JSON.stringify({ ...old, displayName: "新しい名前", photoURL: "" })));
  data.delete("users/a/avatar");
  data.set("users/a/invites.json", Buffer.from('{"invites":[],"updatedAt":42}'));
  const final = join(root, "frozen.sqlite");
  assert.deepEqual(await backup(api, final, previous), { objects: data.size, reused: 5 });
  const frozen = openSnapshot(final);
  t.after(() => frozen.db.close());
  const plan = await buildPlan(frozen);
  t.after(() => plan.db.close());
  assert.equal(plan.summary.avatars, 0);
  assert.equal(plan.db.prepare("SELECT display_name FROM users WHERE uid='a'").get()!.display_name, "新しい名前");
  const damaged = new DatabaseSync(path);
  damaged.prepare("UPDATE manifest SET complete = 1").run();
  damaged.close();
  assert.throws(() => openSnapshot(path), /チェックサム/);
});

test("権限不足・改変・リポジトリ配下の保存を拒否する", async t => {
  const root = directory(t);
  const path = join(root, "test.sqlite");
  await backup(mockR2(objects()), path);
  chmodSync(path, 0o644);
  assert.throws(() => openSnapshot(path), /600/);
  chmodSync(path, 0o600);
  const damaged = new DatabaseSync(path);
  damaged.prepare("UPDATE objects SET body = ? WHERE key = ?").run(Buffer.from("z"), "friendcodes/ABCD2345");
  damaged.close();
  assert.throws(() => openSnapshot(path), /チェックサム/);
  mkdirSync(join(root, ".git"));
  await assert.rejects(backup(mockR2(objects()), join(root, "invalid-test.sqlite")), /Git/);
});

test("同じDDLでドライランし、フォロー順・既読・旧ゲームID・画像をローカル D1 と全件照合する", async t => {
  const data = objects();
  const plan = await planFor(t, data);
  const query = await database(t);
  const { users, follows, invites, unread, avatars, resized } = plan.summary;
  assert.deepEqual({ users, follows, invites, unread, avatars, resized },
    { users: 3, follows: 4, invites: 2, unread: 1, avatars: 1, resized: 0 });
  assert.equal((await query("SELECT * FROM users")).results.length, 0);
  assert.deepEqual(await transfer(query, plan), { inserted: 10 });
  await verify(query, plan);
  const profile = (await query("SELECT * FROM users WHERE uid = 'a'")).results[0];
  assert.equal(profile.friend_code, "ABCD2345");
  assert.equal(profile.display_name, "テスト ' a");
  assert.equal(profile.card_style, '{"bgPattern":"dots"}');
  assert.equal(profile.favorite_games, '["nana","old-id"]');
  assert.equal(profile.photo_url, "https://example.invalid/users/a/avatar?v=7");
  assert.equal((await query("SELECT hex(data) AS hex FROM avatars")).results[0].hex,
    data.get("users/a/avatar")!.toString("hex").toUpperCase());
  assert.deepEqual((await query("SELECT friend_uid FROM follows WHERE owner_uid='a' ORDER BY following_order")).results,
    [{ friend_uid: "c" }, { friend_uid: "b" }]);
  assert.deepEqual((await query("SELECT owner_uid FROM follows WHERE friend_uid='a' ORDER BY follower_order")).results,
    [{ owner_uid: "b" }, { owner_uid: "c" }]);
  assert.deepEqual((await query("SELECT invite_id, read_at FROM invites ORDER BY created_at DESC, id DESC")).results,
    [{ invite_id: "one", read_at: null }, { invite_id: "two", read_at: 123456790 }]);
  assert.deepEqual(await transfer(query, plan), { inserted: 0 });
  await query("UPDATE avatars SET data = x'AB'");
  await assert.rejects(verify(query, plan), /avatars/);
  await assert.rejects(transfer(query, plan), /avatars/);
  assert.equal((await query("SELECT hex(data) AS hex FROM avatars")).results[0].hex, "AB");
});

test("同じ UID の別コードも保持し、再実行時は別コードの差分も検出する", async t => {
  const data = objects();
  data.set("friendcodes/ABCDE456", Buffer.from("a"));
  const plan = await planFor(t, data);
  assert.equal(plan.summary.aliases, 1);
  const query = await database(t);
  assert.deepEqual(await transfer(query, plan), { inserted: 11 });
  await verify(query, plan);
  assert.deepEqual(await transfer(query, plan), { inserted: 0 });
  const row = (await query("SELECT * FROM friend_code_aliases WHERE code='abcde456'")).results[0];
  assert.equal(row.uid, "a");
  await query("UPDATE friend_code_aliases SET uid='b'");
  await assert.rejects(verify(query, plan), /friend_code_aliases/);
});

test("書き込み予算で中断後に同じバックアップの未投入分だけを再開できる", async t => {
  const plan = await planFor(t);
  const query = await database(t);
  await assert.rejects(transfer(query, plan, 8), /予算/);
  const partial = (await query("SELECT uid FROM users")).results.length;
  assert.ok(partial > 0 && partial < 3);
  await assert.rejects(verify(query, plan), /完了/);
  const changed = objects();
  changed.set("users/b/following.json", Buffer.from('{"uids":["a"],"updatedAt":987}'));
  await assert.rejects(transfer(query, await planFor(t, changed)), /別のバックアップ/);
  assert.deepEqual(await transfer(query, plan), { inserted: 10 - partial });
  await verify(query, plan);
  await query("DELETE FROM follows");
  await assert.rejects(transfer(query, plan), /follows/);
  assert.deepEqual((await query("SELECT * FROM follows")).results, []);
});

test("別のデータや同一件数の不一致がある D1 に上書きしない", async t => {
  const plan = await planFor(t);
  const query = await database(t);
  await query("INSERT INTO users (uid, display_name, friend_code, photo_url, created_at, updated_at) VALUES ('a','a','ZZZZ5555','',1,1)");
  await assert.rejects(transfer(query, plan), /空では/);
  assert.equal((await query("SELECT * FROM user_import")).results.length, 0);
  await query("DELETE FROM users");
  await assert.rejects(transfer(query, plan, 8), /予算/);
  await query("UPDATE users SET display_name = 'changed'");
  await assert.rejects(transfer(query, plan), /users/);
});

test("REST 形式の文字列パラメータでもページ境界を越えた全項目を照合する", async t => {
  const data = objects();
  for (let i = 0; i < 208; i++) {
    const uid = "x" + i;
    const friendCode = "Z" + String(i).padStart(7, "0");
    data.set(`friendcodes/${friendCode}`, Buffer.from(uid));
    data.set(`users/${uid}/profile.json`, Buffer.from(JSON.stringify({
      uid, displayName: uid, friendCode, photoURL: "", createdAt: i, updatedAt: i,
    })));
  }
  const plan = await planFor(t, data);
  const local = await database(t);
  const id = "12345678-1234-1234-1234-123456789abc";
  const remote: Query = remoteQuery(async (route, request) => {
    assert.equal(route, "d1/database/" + id + "/query");
    const { sql, params } = request as { sql: string; params: string[] };
    assert.ok(params.every(value => typeof value === "string"));
    assert.ok(!sql.includes("テスト"));
    const result = await local(sql, params);
    return Response.json({ success: true, result: [{ ...result, success: true }] });
  }, id);
  assert.deepEqual(await transfer(remote, plan), { inserted: 218 });
  await verify(remote, plan);
});

function jpegOfSize(jpeg: Buffer, size: number) {
  // 正常な JPEG のコメントセグメントで長さを調整する。
  const comment = Buffer.alloc(size - jpeg.length, 0x61);
  comment.writeUInt16BE(0xfffe);
  comment.writeUInt16BE(comment.length - 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), comment, jpeg.subarray(2)]);
}

test("64 KiB ちょうどの画像9人分を分割して送り、再実行後も全バイトが一致する", async t => {
  const data = objects();
  const full = jpegOfSize(data.get("users/a/avatar")!, 65536);
  data.set("users/a/avatar", full);
  for (let i = 0; i < 8; i++) {
    const uid = "p" + i;
    const friendCode = "ABCDEF0" + i;
    data.set("friendcodes/" + friendCode, Buffer.from(uid));
    data.set("users/" + uid + "/profile.json", Buffer.from(JSON.stringify({
      uid, displayName: uid, friendCode, photoURL: "/users/" + uid + "/avatar?v=3", createdAt: i, updatedAt: i,
    })));
    data.set("users/" + uid + "/avatar", full);
  }
  const plan = await planFor(t, data);
  assert.equal(plan.summary.avatarBytes, 9 * 65536);
  assert.equal(plan.summary.resized, 0);
  const db = await database(t);
  let writes = 0;
  const query: Query = async (sql, params) => {
    if (sql.includes("INSERT INTO avatars")) {
      writes++;
      assert.ok(Buffer.byteLength(params![0]) <= 512 * 1024);
    }
    return db(sql, params);
  };
  assert.deepEqual(await transfer(query, plan), { inserted: 26 });
  assert.ok(writes > 2);
  assert.deepEqual(await transfer(query, plan), { inserted: 0 });
  await verify(query, plan);
});

test("64 KiB 超の旧画像は承認なしで進めず、承認後もバックアップ原本は変わらない", async t => {
  const data = objects();
  const large = jpegOfSize(data.get("users/a/avatar")!, 65537);
  data.set("users/a/avatar", large);
  const source = await snapshot(t, data);
  await assert.rejects(buildPlan(source), /64 KiB/);
  const plan = await buildPlan(source, true);
  t.after(() => plan.db.close());
  assert.equal(plan.summary.resized, 1);
  assert.ok(plan.summary.avatarBytes <= 65536);
  const db = await database(t);
  await transfer(db, plan);
  await verify(db, plan);
  const raw = source.db.prepare("SELECT body FROM objects WHERE key='users/a/avatar'").get()!.body;
  assert.deepEqual(Buffer.from(raw as Uint8Array), large);
});

test("縮小が承認されてもアニメーションの制御チャンクがある PNG は静止画にしない", async t => {
  const data = objects();
  const png = createCanvas(128, 128).toBuffer("image/png");
  const animation = Buffer.alloc(20);
  animation.writeUInt32BE(8);
  animation.write("acTL", 4);
  animation.writeUInt32BE(2, 8);
  const padding = Buffer.alloc(65536 + 12);
  padding.writeUInt32BE(65536);
  padding.write("tEXt", 4);
  data.set("users/a/avatar", Buffer.concat([png.subarray(0, 33), animation, padding, png.subarray(33)]));
  const api = mockR2(data);
  const path = join(directory(t), "image.sqlite");
  await backup(async route => {
    const response = await api(route);
    if (route.endsWith("avatar")) response.headers.set("Content-Type", "image/png");
    return response;
  }, path);
  const source = openSnapshot(path);
  t.after(() => source.db.close());
  await assert.rejects(buildPlan(source, true), /アニメーション/);
});

test("CLI で Wrangler のローカル D1 に投入・照合し、個人情報を出さず未承認の本番操作を拒む", async t => {
  const root = directory(t);
  const path = join(root, "snapshot.sqlite");
  const local = join(root, "local");
  mkdirSync(local, { mode: 0o700 });
  await backup(mockR2(objects()), path);
  const run = (args: string[], status = 0) => {
    const result = spawnSync(process.execPath, args, {
      encoding: "utf8",
      env: {
        PATH: process.env.PATH, HOME: root, CI: "true", WRANGLER_SEND_METRICS: "false",
        WRANGLER_REGISTRY_PATH: join(root, "registry"), WRANGLER_LOG_PATH: join(root, "logs"),
      },
      timeout: 30_000,
    });
    const output = result.stdout + result.stderr;
    assert.equal(result.status, status, output);
    assert.doesNotMatch(output, /テスト|ABCD2345|example\.invalid/);
    return output;
  };
  const cli = ["--import", "tsx", "scripts/user-migration/cli.ts", "--snapshot", path];
  assert.match(run([...cli, "import", "--remote"], 1), /--writes-frozen/);
  assert.match(run([...cli, "dry-run"]), /avatars: 1/);
  run(["node_modules/wrangler/bin/wrangler.js", "d1", "migrations", "apply", "USER_DB",
    "--local", "--config", "packages/worker/wrangler.toml", "--persist-to", local]);
  const offline = [...cli, "--local", local];
  assert.match(run([...offline, "import"]), /inserted: 10/);
  assert.match(run([...offline, "verify"]), /verified: true/);
  assert.match(run([...offline, "import"]), /inserted: 0/);
});

test("不完全な関係・索引・画像、未知データを暗黙に捨てない", async t => {
  for (const [key, replacement, reason] of [
    ["users/a/followers.json", null, /フォロー/],
    ["users/a/following.json", '{"uids":["missing"],"updatedAt":1}', /フォロー/],
    ["friendcodes/ABCD2345", "b", /コード/],
    ["friendcodes/ABCDE456", "missing", /コード/],
    ["friendcodes/BCDE3456", null, /コード/],
    ["users/a/avatar", null, /画像/],
    ["users/a/avatar", "broken", /画像/],
    ["users/b/avatar", "orphan", /画像/],
    ["users/a/invites.json", "{", /JSON/],
    ["users/a/unknown.json", "{}", /未対応/],
  ] as const) {
    const data = objects();
    if (replacement === null) data.delete(key);
    else data.set(key, Buffer.from(replacement));
    await assert.rejects(buildPlan(await snapshot(t, data)), reason);
  }
});
