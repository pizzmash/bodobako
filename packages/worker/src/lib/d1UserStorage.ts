import type { PlayerCardStyle } from "@bodobako/shared";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateFriendCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), n => CODE_CHARS[n % CODE_CHARS.length]).join("");
}

interface ProfileRow {
  uid: string;
  display_name: string;
  photo_url: string;
  card_style: string | null;
  favorite_games: string | null;
  friend_code: string;
  created_at: number;
  updated_at: number;
}

function publicProfile(row: Pick<ProfileRow, "uid" | "display_name" | "photo_url" | "card_style">) {
  return {
    uid: row.uid,
    displayName: row.display_name,
    photoURL: row.photo_url,
    ...(row.card_style !== null ? { cardStyle: JSON.parse(row.card_style) as PlayerCardStyle } : {}),
  };
}

function profile(row: ProfileRow) {
  return {
    ...publicProfile(row),
    friendCode: row.friend_code,
    ...(row.favorite_games !== null ? { favoriteGames: JSON.parse(row.favorite_games) as string[] } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getPublicProfile(db: D1Database, uid: string) {
  const row = await db.prepare(
    "SELECT uid, display_name, photo_url, card_style FROM users WHERE uid = ?",
  ).bind(uid).first<Pick<ProfileRow, "uid" | "display_name" | "photo_url" | "card_style">>();
  return row && publicProfile(row);
}

export async function getProfile(db: D1Database, uid: string) {
  const row = await db.prepare("SELECT * FROM users WHERE uid = ?").bind(uid).first<ProfileRow>();
  return row && profile(row);
}

export async function getProfileByFriendCode(db: D1Database, code: string) {
  const row = await db.prepare(`
    SELECT * FROM users WHERE friend_code = ?1
    UNION ALL
    SELECT u.* FROM friend_code_aliases a JOIN users u ON u.uid = a.uid WHERE a.code = ?1
    LIMIT 1
  `).bind(code).first<ProfileRow>();
  return row && profile(row);
}

export async function upsertProfile(db: D1Database, uid: string, displayName: string, photoURL: string) {
  // UID が同じなら他の設定と既存の写真は維持。コードの競合だけを再抽選する。
  const statement = db.prepare(`
    INSERT INTO users (uid, display_name, friend_code, photo_url, created_at, updated_at)
    SELECT ?1, ?2, ?3, ?4, ?5, ?5
    WHERE NOT EXISTS (SELECT 1 FROM friend_code_aliases WHERE code = ?3)
       OR EXISTS (SELECT 1 FROM users WHERE uid = ?1)
    ON CONFLICT(uid) DO UPDATE SET
      display_name = excluded.display_name,
      photo_url = CASE WHEN users.photo_url = '' THEN excluded.photo_url ELSE users.photo_url END,
      updated_at = excluded.updated_at
    WHERE users.display_name <> excluded.display_name
       OR (users.photo_url = '' AND excluded.photo_url <> '')
    ON CONFLICT(friend_code) DO NOTHING
    RETURNING *
  `);
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await statement.bind(uid, displayName, generateFriendCode(), photoURL, Date.now()).first<ProfileRow>();
    if (row) return profile(row);
    // 同一内容の再送は書き込まない。
    const existing = await getProfile(db, uid);
    if (existing) return existing;
  }
  throw new Error("フレンドコードを生成できません");
}

export async function updateSetting(
  db: D1Database, uid: string, setting: "card_style" | "favorite_games", value: PlayerCardStyle | string[],
) {
  const column = setting === "card_style" ? "card_style" : "favorite_games";
  const row = await db.prepare(`
    UPDATE users SET ${column} = ?1, updated_at = ?2
    WHERE uid = ?3 AND ${column} IS NOT ?1 RETURNING *
  `).bind(JSON.stringify(value), Date.now(), uid).first<ProfileRow>();
  return row ? profile(row) : getProfile(db, uid);
}

export async function putAvatar(
  db: D1Database, uid: string, data: ArrayBuffer, contentType: string, photoURL: string,
) {
  // batch 内でのみ写真の URL と実体を変更。未登録ならどちらも書き込まない。
  const [updated] = await db.batch([
    db.prepare("UPDATE users SET photo_url = ?, updated_at = ? WHERE uid = ?")
      .bind(photoURL, Date.now(), uid),
    db.prepare(`
      INSERT INTO avatars (uid, content_type, data)
      SELECT uid, ?2, ?3 FROM users WHERE uid = ?1
      ON CONFLICT(uid) DO UPDATE SET content_type = excluded.content_type, data = excluded.data
    `).bind(uid, contentType, data),
  ]);
  return updated.meta.changes > 0;
}

export async function deleteAvatar(db: D1Database, uid: string, fallbackPhotoURL: string) {
  await db.batch([
    db.prepare("DELETE FROM avatars WHERE uid = ?").bind(uid),
    db.prepare("UPDATE users SET photo_url = ?1, updated_at = ?2 WHERE uid = ?3 AND photo_url <> ?1")
      .bind(fallbackPhotoURL, Date.now(), uid),
  ]);
}

export async function getAvatar(db: D1Database, uid: string) {
  const row = await db.prepare("SELECT content_type, data FROM avatars WHERE uid = ?")
    .bind(uid).first<{ content_type: string; data: number[] }>();
  return row && { contentType: row.content_type, data: new Uint8Array(row.data) };
}

export async function getFollowing(db: D1Database, uid: string) {
  const { results } = await db.prepare(`
    SELECT u.* FROM follows f JOIN users u ON u.uid = f.friend_uid
    WHERE f.owner_uid = ? ORDER BY f.following_order, f.id DESC
  `).bind(uid).all<ProfileRow>();
  return results.map(profile);
}

export async function getFollowers(db: D1Database, uid: string) {
  const { results } = await db.prepare(`
    SELECT u.*, reciprocal.id IS NOT NULL AS is_following
    FROM follows f JOIN users u ON u.uid = f.owner_uid
    LEFT JOIN follows reciprocal
      ON reciprocal.owner_uid = f.friend_uid AND reciprocal.friend_uid = f.owner_uid
    WHERE f.friend_uid = ? ORDER BY f.follower_order, f.id DESC
  `).bind(uid).all<ProfileRow & { is_following: number }>();
  return results.map(row => ({ ...profile(row), isFollowing: !!row.is_following }));
}

export async function addFollow(
  db: D1Database, ownerUid: string, friendUid: string, requireRequest = false,
) {
  const result = await db.prepare(`
    INSERT INTO follows (owner_uid, friend_uid)
    SELECT uid, ?2 FROM users
    WHERE uid = ?1 AND uid <> ?2 AND EXISTS (SELECT 1 FROM users WHERE uid = ?2)
      AND (?3 = 0 OR EXISTS (SELECT 1 FROM follows WHERE owner_uid = ?2 AND friend_uid = ?1))
    ON CONFLICT(owner_uid, friend_uid) DO NOTHING
  `).bind(ownerUid, friendUid, requireRequest ? 1 : 0).run();
  if (result.meta.changes) return "created";
  const existing = await db.prepare("SELECT 1 FROM follows WHERE owner_uid = ? AND friend_uid = ?")
    .bind(ownerUid, friendUid).first();
  return existing ? "exists" : "missing";
}

export async function removeFollow(db: D1Database, ownerUid: string, friendUid: string, mutual = false) {
  const statement = db.prepare("DELETE FROM follows WHERE owner_uid = ? AND friend_uid = ?");
  const first = statement.bind(ownerUid, friendUid);
  if (mutual) await db.batch([first, statement.bind(friendUid, ownerUid)]);
  else await first.run();
}
