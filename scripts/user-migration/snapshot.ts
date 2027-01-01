import { createHash } from "node:crypto";
import { closeSync, lstatSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { check, privateDirectory, type RequestApi } from "./common.js";

const objectsRoute = "r2/buckets/bodobako-user-data/objects";
const changed = "R2 の変更を検出しました。全経路での更新停止を確認し、新しいバックアップを取ってください";
const damaged = "バックアップの形式・件数・チェックサムに問題があります";

interface ObjectInfo {
  key: string;
  etag: string;
  size: number;
  last_modified: string;
  http_metadata?: { contentType?: string };
}

type Listing = {
  success: boolean;
  result: ObjectInfo[];
  result_info?: { is_truncated: boolean; cursor?: string };
};

function etag(value: string) {
  return value.replace(/^"|"$/g, "");
}

function checkObjectTag(header: string, listed: string, data: Uint8Array) {
  // API の圧縮で W/ や -gzip が付く場合がある。単一パートなら展開後の本文も照合する。
  if (/^[a-f0-9]{32}$/i.test(listed)) {
    const value = etag(header.replace(/^W\//, "")).replace(/-(gzip|br)$/, "");
    check(value === listed && createHash("md5").update(data).digest("hex") === listed.toLowerCase(), changed);
  } else {
    check(etag(header) === listed, changed);
  }
}

async function list(api: RequestApi) {
  const items = new Map<string, ObjectInfo>();
  const seen = new Set<string>();
  let cursor = "";
  do {
    const url = objectsRoute + "?per_page=1000" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    const { success, result, result_info: info } = await (await api(url)).json() as Listing;
    // R2 の REST API は最終ページで result_info 自体を省略する。
    check(success && Array.isArray(result) && (info === undefined || typeof info?.is_truncated === "boolean"),
      "R2 一覧の取得に失敗しました");
    for (const item of result) {
      check(item.key && item.etag && item.last_modified && Number.isSafeInteger(item.size) && !items.has(item.key),
        "R2 一覧の項目が不正です");
      items.set(item.key, { ...item, etag: etag(item.etag) });
    }
    cursor = info?.is_truncated ? info.cursor ?? "" : "";
    check(!info?.is_truncated || (cursor && !seen.has(cursor)), "R2 一覧のページが不完全です");
    seen.add(cursor);
  } while (cursor);
  check(items.size > 0, "R2 の対象が空です");
  return items;
}

function digest(db: DatabaseSync, complete: number) {
  const hash = createHash("sha256").update("bodobako-user-data/v1/" + complete + "\n");
  let count = 0;
  for (const row of db.prepare("SELECT * FROM objects ORDER BY key").iterate()) {
    const body = row.body as Uint8Array;
    check(body.byteLength === row.size, damaged);
    const content = createHash("sha256").update(body).digest("hex");
    hash.update(JSON.stringify([row.key, row.etag, row.modified, row.metadata, row.content_type, row.size, content]) + "\n");
    count++;
  }
  return { count, sha256: hash.digest("hex") };
}

function readSnapshot(path: string, allowPartial: boolean) {
  privateDirectory(dirname(path));
  const stat = lstatSync(path);
  check(stat.isFile() && stat.nlink === 1 && !(stat.mode & 0o077), "バックアップには権限 600 の通常ファイルが必要です");
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const saved = db.prepare("SELECT * FROM manifest").get();
    check(saved?.complete === 0 || saved?.complete === 1, damaged);
    const { count, sha256 } = digest(db, saved.complete);
    check(count && saved.count === count && saved.sha256 === sha256, damaged);
    check(allowPartial || saved.complete, "未完了のバックアップは再取得の --base 専用です");
    return { db, count, sha256 };
  } catch (error) {
    db.close();
    throw error;
  }
}

export function openSnapshot(path: string) {
  return readSnapshot(path, false);
}

// バックアップの途中で失敗した場合も、確認済みのオブジェクトは次の取得で再利用できる。
export function openBase(path: string) {
  return { db: readSnapshot(path, true).db };
}

export type Snapshot = ReturnType<typeof openSnapshot>;

export async function checkSource(api: RequestApi, db: DatabaseSync) {
  const current = await list(api);
  for (const row of db.prepare("SELECT key, etag, size, modified, content_type FROM objects").iterate()) {
    const item = current.get(String(row.key));
    check(item && item.etag === row.etag && item.size === row.size && item.last_modified === row.modified &&
      (!item.http_metadata?.contentType || item.http_metadata.contentType === row.content_type), changed);
    current.delete(item.key);
  }
  check(current.size === 0, changed);
}

// 既存のバックアップは常に読み取り専用。凍結前の予備取得分は同一オブジェクトだけ再利用できる。
export async function backup(api: RequestApi, path: string, base?: Pick<Snapshot, "db">) {
  privateDirectory(dirname(path));
  closeSync(openSync(path, "wx", 0o600));
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      CREATE TABLE objects (
        key TEXT PRIMARY KEY, etag TEXT NOT NULL, size INTEGER NOT NULL, modified TEXT NOT NULL,
        metadata TEXT NOT NULL, content_type TEXT, body BLOB NOT NULL
      );
      CREATE TABLE manifest (count INTEGER NOT NULL, sha256 TEXT NOT NULL, complete INTEGER NOT NULL);
    `);
    const insert = db.prepare("INSERT INTO objects VALUES (?, ?, ?, ?, ?, ?, ?)");
    const previous = base?.db.prepare(
      "SELECT content_type, body FROM objects WHERE key = ? AND etag = ? AND size = ? AND modified = ?",
    );
    const items = await list(api);
    db.exec("BEGIN IMMEDIATE");
    let reused = 0;
    let complete = 0;
    try {
      for (const item of items.values()) {
        const { key, size, last_modified: modified } = item;
        const cached = previous?.get(key, item.etag, size, modified);
        let data: Uint8Array;
        let type: string | null;
        if (cached && (!item.http_metadata?.contentType || item.http_metadata.contentType === cached.content_type)) {
          data = cached.body as Uint8Array;
          type = cached.content_type as string | null;
          reused++;
        } else {
          check(key !== "." && key !== "..", "R2 のキー形式が不正です");
          const response = await api(objectsRoute + "/" + encodeURIComponent(key));
          data = new Uint8Array(await response.arrayBuffer());
          checkObjectTag(response.headers.get("ETag") ?? "", item.etag, data);
          type = item.http_metadata?.contentType ?? response.headers.get("Content-Type");
        }
        check(data.byteLength === size, changed);
        insert.run(key, item.etag, size, modified, JSON.stringify(item), type, data);
      }
      await checkSource(api, db);
      complete = 1;
    } finally {
      // 通信失敗や更新を検知した場合も、未完了と明記しハッシュを計算してから保存する。
      const { count, sha256 } = digest(db, complete);
      check(!complete || count === items.size, damaged);
      db.prepare("INSERT INTO manifest VALUES (?, ?, ?)").run(count, sha256, complete);
      db.exec("COMMIT");
    }
    return { objects: items.size, reused };
  } finally {
    db.close();
  }
}
