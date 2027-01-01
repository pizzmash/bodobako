import type { D1Database } from "@cloudflare/workers-types";
import { check, type RequestApi } from "./common.js";
import { migrations, type Plan } from "./plan.js";

type Row = Record<string, unknown>;
type Result = { results: Row[]; meta: { changes: number; rows_written?: number } };
export type Query = (sql: string, params?: string[]) => Promise<Result>;

export function localQuery(db: D1Database): Query {
  return (sql, params = []) => db.prepare(sql).bind(...params).all<Row>();
}

export function remoteQuery(api: RequestApi, databaseId: string): Query {
  check(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(databaseId) && !/^0[-0]+$/.test(databaseId),
    "移行先 D1 の UUID を確認してください");
  return async (sql, params = []) => {
    const res = await api(`d1/database/${databaseId}/query`, { sql, params });
    const response = await res.json() as { success: boolean; result: (Result & { success: boolean })[] };
    const [result] = response.result ?? [];
    check(response.success && response.result.length === 1 && result?.success && Array.isArray(result.results),
      "D1 クエリに失敗しました");
    return result;
  };
}

// 先頭列がページ送り用の主キー。画像は API の文字列パラメータを使い D1 側で BLOB に戻す。
const tables = [
  { name: "users", columns: ["uid", "display_name", "friend_code", "photo_url", "card_style", "favorite_games", "created_at", "updated_at"], writes: 3 },
  { name: "friend_code_aliases", columns: ["code", "uid"], writes: 3 },
  { name: "follows", columns: ["id", "owner_uid", "friend_uid", "following_order", "follower_order"], writes: 3 },
  { name: "invites", columns: ["id", "invite_id", "invited_uid", "inviter_uid", "inviter_name", "room_code", "game_id", "status", "created_at", "read_at"], writes: 5 },
  { name: "avatars", columns: ["uid", "content_type", "data"], writes: 2 },
];
type Table = typeof tables[number];

function page(table: Table, after?: string) {
  const key = table.columns[0];
  const columns = table.columns.map(c => c === "data" ? "hex(data) AS data" : c);
  const where = after === undefined ? "" : `WHERE ${key} > ?`;
  const limit = table.name === "avatars" ? 8 : 200;
  return {
    sql: `SELECT ${columns.join(",")} FROM ${table.name} ${where} ORDER BY ${key} LIMIT ${limit}`,
    params: after === undefined ? [] : [after],
  };
}

async function state(query: Query, plan: Plan) {
  const schema = await query("SELECT name FROM d1_migrations ORDER BY id");
  check(JSON.stringify(schema.results.map(row => row.name)) === JSON.stringify(migrations),
    "D1 のマイグレーション履歴が移行ツールと一致しません");
  const { results: [row] } = await query("SELECT fingerprint, completed FROM user_import WHERE id = 1");
  check(!row || row.fingerprint === plan.fingerprint, "別のバックアップを取り込んだ D1 には書き込めません");
  return row;
}

// 再開時は、各テーブルで既存の全行がバックアップの先頭から完全に一致する場合だけ続きを許可する。
async function compare(query: Query, plan: Plan, partial: boolean) {
  const cursors = new Map<string, string>();
  for (const table of tables) {
    const mismatch = `${table.name} の件数または内容が一致しません`;
    while (true) {
      const { sql, params } = page(table, cursors.get(table.name));
      const expected = plan.db.prepare(sql).all(...params);
      const { results } = await query(sql, params);
      check(partial ? results.length <= expected.length : results.length === expected.length, mismatch);
      if (!results.length) break;
      for (const [i, row] of results.entries()) {
        check(table.columns.every(column => row[column] === expected[i][column]), mismatch);
      }
      cursors.set(table.name, String(results.at(-1)![table.columns[0]]));
    }
  }
  return cursors;
}

export async function verify(query: Query, plan: Plan) {
  const row = await state(query, plan);
  check(row?.completed === 1, "移行が完了していません");
  await compare(query, plan, false);
  const foreignKeys = await query("PRAGMA foreign_key_check");
  check(!foreignKeys.results.length, "D1 の外部キーが不整合です");
}

async function append(query: Query, table: Table, rows: Row[], fingerprint: string) {
  const columns = table.columns.map(column => {
    const value = `json_extract(value, '$.${column}')`;
    return column === "data" ? `unhex(${value})` : value;
  });
  const { meta } = await query(`
    INSERT INTO ${table.name} (${table.columns.join(",")})
    SELECT ${columns.join(",")} FROM json_each(?1)
    WHERE EXISTS (SELECT 1 FROM user_import WHERE id = 1 AND fingerprint = ?2 AND completed = 0)
  `, [JSON.stringify(rows), fingerprint]);
  check(meta.changes === rows.length, "書き込み件数が一致しません");
  return Math.max(meta.rows_written ?? 0, rows.length * table.writes);
}

export async function transfer(query: Query, plan: Plan, writeBudget = 80_000) {
  check(plan.summary.pageBytes < 500_000_000, "推定容量が 500 MB 以上です。分割計画を確認してください");
  let row = await state(query, plan);
  if (row?.completed === 1) {
    await verify(query, plan);
    return { inserted: 0 };
  }
  if (!row) {
    const empty = tables.map(t => `NOT EXISTS (SELECT 1 FROM ${t.name})`).join(" AND ");
    const result = await query(`INSERT INTO user_import (id, fingerprint) SELECT 1, ? WHERE ${empty}`, [plan.fingerprint]);
    check(result.meta.changes === 1, "移行先が空ではありません");
    row = await state(query, plan);
    check(row?.completed === 0, "移行状態が変更されました");
  }
  const cursors = await compare(query, plan, true);
  let inserted = 0;
  let remaining = writeBudget - 2;
  for (const table of tables) {
    let after = cursors.get(table.name);
    while (true) {
      const { sql, params } = page(table, after);
      const rows = plan.db.prepare(sql).all(...params);
      if (!rows.length) break;
      // 1クエリを約 512 KiB 以内に抑える。上限に近い場合は残りの行だけ翌日再開。
      rows.length = Math.max(0, Math.min(rows.length, Math.floor(remaining / table.writes)));
      while (Buffer.byteLength(JSON.stringify(rows)) > 512 * 1024) {
        rows.length = Math.floor(rows.length / 2);
      }
      check(rows.length, "今回の書き込み予算に達しました。残枠を確認後、同じバックアップで再開してください");
      remaining -= await append(query, table, rows, plan.fingerprint);
      inserted += rows.length;
      after = String(rows.at(-1)![table.columns[0]]);
    }
  }
  await compare(query, plan, false);
  const done = await query(
    "UPDATE user_import SET completed = 1 WHERE id = 1 AND fingerprint = ? AND completed = 0",
    [plan.fingerprint],
  );
  check(done.meta.changes === 1, "移行完了の記録に失敗しました");
  return { inserted };
}
