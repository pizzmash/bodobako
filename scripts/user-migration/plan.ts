import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { MAX_AVATAR_BYTES, validAvatar } from "../../packages/worker/src/lib/avatar.js";
import { check, MigrationError } from "./common.js";
import type { Snapshot } from "./snapshot.js";

export const migrations = [
  "0001_user_data.sql", "0002_invite_sender_index.sql", "0003_user_import.sql", "0004_friend_code_aliases.sql",
];
const invalid = "R2 オブジェクトの形式が不正です";
const relationshipError = "フォロー・フォロワーの不一致、重複または参照先の欠落があります";
const avatarError = "画像とプロフィール URL の不一致または破損があります";
const codeError = "フレンドコードの重複、欠落または所有者の不一致があります";
const decoder = new TextDecoder("utf-8", { fatal: true });

function record(value: unknown, keys?: string[]): asserts value is Record<string, unknown> {
  check(value && typeof value === "object" && !Array.isArray(value), invalid);
  check(!keys || Object.keys(value).every(key => keys.includes(key)), "未対応の R2 フィールドがあります");
}

function string(value: unknown) {
  check(typeof value === "string" && value.length && !value.includes("\0"), invalid);
  return value;
}

function time(value: unknown) {
  check(typeof value === "number" && Number.isSafeInteger(value) && value >= 0, invalid);
  return value;
}

function parse(body: Uint8Array): unknown {
  try {
    return JSON.parse(decoder.decode(body));
  } catch {
    throw new MigrationError("R2 の JSON を読み取れません");
  }
}

async function avatar(body: Uint8Array, type: string) {
  check(validAvatar(body, type), avatarError);
  const input = Buffer.from(body);
  // PNG は静止画と同じシグネチャで複数フレームを持てる。縮小で先頭フレームだけ残さない。
  if (body.byteLength > MAX_AVATAR_BYTES && type === "image/png") {
    for (let offset = 33; offset + 12 <= input.length; offset += input.readUInt32BE(offset) + 12) {
      const chunk = input.toString("ascii", offset + 4, offset + 8);
      check(chunk !== "acTL", "アニメーション画像の縮小は個別の確認が必要です");
      if (chunk === "IDAT") break;
    }
  }
  // 取り込み前に管理端末でデコードも確認。Worker には画像処理ライブラリを含めない。
  const image = await loadImage(input).catch(() => null);
  check(image?.width && image.height, avatarError);
  if (body.byteLength <= MAX_AVATAR_BYTES) return { data: body, type };
  const ratio = Math.min(1, 128 / Math.max(image.width, image.height));
  const canvas = createCanvas(Math.max(1, Math.round(image.width * ratio)), Math.max(1, Math.round(image.height * ratio)));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const outputType = type === "image/jpeg" ? type : "image/webp";
  const data = canvas.toBuffer(outputType, 90);
  check(data.length <= MAX_AVATAR_BYTES && validAvatar(data, outputType), "画像の縮小に失敗しました");
  return { data, type: outputType };
}

function populateUsers(db: DatabaseSync, source: DatabaseSync) {
  const insert = db.prepare(`INSERT INTO users
    (uid, display_name, friend_code, photo_url, card_style, favorite_games, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const keys = new Set<string>();
  const lookup = source.prepare("SELECT body FROM objects WHERE key = ?");
  const profiles = source.prepare("SELECT key, body FROM objects WHERE key GLOB 'users/*/profile.json' ORDER BY key");
  for (const row of profiles.iterate()) {
    const p = parse(row.body as Uint8Array);
    record(p, ["uid", "displayName", "friendCode", "photoURL", "cardStyle", "favoriteGames", "createdAt", "updatedAt"]);
    const uid = string(p.uid);
    check(uid.length <= 128 && !uid.includes("/") && row.key === `users/${uid}/profile.json`, invalid);
    const code = string(p.friendCode);
    const index = lookup.get(`friendcodes/${code}`);
    check(/^[A-Z0-9]{8}$/.test(code) && index && decoder.decode(index.body as Uint8Array) === uid, codeError);
    check(typeof p.photoURL === "string" && !p.photoURL.includes("\0"), invalid);
    const path = p.photoURL && new URL(p.photoURL, "https://example.invalid").pathname;
    if (path && /^\/users\/[^/]+\/avatar$/.test(path)) {
      check(decodeURIComponent(path) === `/users/${uid}/avatar`, avatarError);
      keys.add(uid);
    }
    if (p.cardStyle !== undefined) record(p.cardStyle);
    if (p.favoriteGames !== undefined) check(Array.isArray(p.favoriteGames) &&
      p.favoriteGames.every(id => typeof id === "string"), invalid);
    insert.run(uid, string(p.displayName), code, p.photoURL, JSON.stringify(p.cardStyle) ?? null,
      JSON.stringify(p.favoriteGames) ?? null, time(p.createdAt), time(p.updatedAt));
  }
  return keys;
}

function insertInvites(db: DatabaseSync, uid: string, value: unknown) {
  record(value, ["invites", "updatedAt"]);
  time(value.updatedAt);
  check(Array.isArray(value.invites) && value.invites.length <= 200, "招待リストの形式または件数が不正です");
  const insert = db.prepare(`INSERT INTO invites
    (invite_id, invited_uid, inviter_uid, inviter_name, room_code, game_id, status, created_at, read_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  // 同じミリ秒に届いた招待も id DESC で元の順番になる。期限経過分もバックアップ通り保持。
  for (const invite of value.invites.reverse()) {
    record(invite, ["inviteId", "inviterUid", "inviterName", "roomCode", "gameId", "status", "createdAt", "readAt"]);
    check(invite.status === "read" || (invite.status === "unread" && invite.readAt === null), invalid);
    insert.run(string(invite.inviteId), uid, string(invite.inviterUid), string(invite.inviterName),
      string(invite.roomCode), string(invite.gameId), invite.status, time(invite.createdAt),
      invite.readAt === null ? null : time(invite.readAt));
  }
}

function followList(body: Uint8Array) {
  const value = parse(body);
  record(value, ["uids", "updatedAt"]);
  time(value.updatedAt);
  check(Array.isArray(value.uids), invalid);
  return value.uids.map(string);
}

async function populate(db: DatabaseSync, source: DatabaseSync, resize: boolean) {
  const expected = populateUsers(db, source);
  const oversized = Number(source.prepare(
    "SELECT count(*) AS n FROM objects WHERE key GLOB 'users/*/avatar' AND size > ?",
  ).get(MAX_AVATAR_BYTES)!.n);
  check(!oversized || resize, `64 KiB 超の画像が ${oversized} 件あります。原本保管と変換の承認が必要です`);
  const follow = db.prepare("INSERT INTO follows (owner_uid, friend_uid, following_order) VALUES (?, ?, ?)");
  const hasUser = db.prepare("SELECT 1 FROM users WHERE uid = ?");
  const owner = db.prepare("SELECT uid FROM users WHERE friend_code = ?");
  const alias = db.prepare("INSERT INTO friend_code_aliases (code, uid) VALUES (?, ?)");
  const saveAvatar = db.prepare("INSERT INTO avatars VALUES (?, ?, ?)");
  for (const row of source.prepare("SELECT key, body, content_type FROM objects ORDER BY key").iterate()) {
    const key = String(row.key);
    const body = row.body as Uint8Array;
    const code = /^friendcodes\/([A-Z0-9]{8})$/.exec(key);
    if (code) {
      const uid = decoder.decode(body);
      const primary = owner.get(code[1]);
      // 旧版の同時登録では、表示されるコードとは別の索引も同じ人を検索できる。
      // 全プロフィールの主コードと索引の一致は populateUsers で先に確認している。
      if (primary) check(primary.uid === uid, codeError);
      else {
        check(hasUser.get(uid), codeError);
        alias.run(code[1], uid);
      }
      continue;
    }
    const match = /^users\/([^/]+)\/(profile\.json|following\.json|followers\.json|invites\.json|avatar)$/.exec(key);
    check(match, "未対応の R2 キーがあります");
    const [, uid, kind] = match;
    check(hasUser.get(uid), "プロフィールのない R2 オブジェクトがあります");
    if (kind === "following.json") {
      followList(body).forEach((target, i) => {
        check(target !== uid && hasUser.get(target), relationshipError);
        follow.run(uid, target, i + 1);
      });
    } else if (kind === "invites.json") {
      insertInvites(db, uid, parse(body));
    } else if (kind === "avatar") {
      check(expected.delete(uid), avatarError);
      const { type, data } = await avatar(body, String(row.content_type));
      saveAvatar.run(uid, type, data);
    }
  }
  check(!expected.size, avatarError);
  const inverse = db.prepare(`UPDATE follows SET follower_order = ?
    WHERE owner_uid = ? AND friend_uid = ? AND follower_order = 0`);
  for (const row of source.prepare("SELECT key, body FROM objects WHERE key GLOB 'users/*/followers.json'").iterate()) {
    const uid = String(row.key).split("/")[1];
    followList(row.body as Uint8Array).forEach((owner, i) => {
      check(inverse.run(i + 1, owner, uid).changes === 1, relationshipError);
    });
  }
  check(!db.prepare("SELECT 1 FROM follows WHERE follower_order = 0 LIMIT 1").get(), relationshipError);
  return oversized;
}

export async function buildPlan(snapshot: Snapshot, resize = false) {
  // D1 に一切送る前に本番と同じ DDL で制約・外部キーまで検査する。
  const db = new DatabaseSync(":memory:");
  try {
    for (const name of migrations) {
      db.exec(readFileSync(new URL(`../../packages/worker/migrations/${name}`, import.meta.url), "utf8"));
    }
    const resized = await populate(db, snapshot.db, resize);
    const count = (sql: string) => Number(Object.values(db.prepare(sql).get()!)[0]);
    const users = count("SELECT count(*) FROM users");
    check(users, "プロフィールがありません");
    const aliases = count("SELECT count(*) FROM friend_code_aliases");
    const follows = count("SELECT count(*) FROM follows");
    const invites = count("SELECT count(*) FROM invites");
    const unread = count("SELECT count(*) FROM invites WHERE status = 'unread'");
    const avatars = count("SELECT count(*) FROM avatars");
    const summary = {
      objects: snapshot.count, users, aliases, follows, invites, unread, avatars, resized,
      avatarBytes: count("SELECT coalesce(sum(length(data)), 0) FROM avatars"),
      pageBytes: count("PRAGMA page_size") * count("PRAGMA page_count"),
      estimatedWrites: 3 * users + 3 * aliases + 3 * follows + 4 * invites + unread + 2 * avatars + 2,
    };
    const fingerprint = createHash("sha256").update(snapshot.sha256 + ":" + resized).digest("hex");
    return { db, summary, fingerprint };
  } catch (error) {
    db.close();
    if (error instanceof MigrationError) throw error;
    throw new MigrationError("変換に失敗しました。形式・一意性・参照先・画像を安全な端末で確認してください");
  }
}

export type Plan = Awaited<ReturnType<typeof buildPlan>>;
