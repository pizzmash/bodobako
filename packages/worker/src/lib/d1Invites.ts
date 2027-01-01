const RETENTION_MS = 60 * 60 * 1000;
const MAX_PER_USER = 200;

interface Invite {
  inviteId: string;
  inviterUid: string;
  inviterName: string;
  roomCode: string;
  gameId: string;
  status: "unread" | "read";
  createdAt: number;
  readAt: number | null;
}

export async function getInvites(db: D1Database, uid: string, status: "unread" | "all") {
  const { results } = await db.prepare(`
    SELECT invite_id AS inviteId, inviter_uid AS inviterUid, inviter_name AS inviterName,
           room_code AS roomCode, game_id AS gameId, status, created_at AS createdAt, read_at AS readAt
    FROM invites
    WHERE invited_uid = ? AND created_at >= ? ${status === "unread" ? "AND status = 'unread'" : ""}
    ORDER BY created_at DESC, id DESC LIMIT 50
  `).bind(uid, Date.now() - RETENTION_MS).all<Invite>();
  return results;
}

export async function addInvites(
  db: D1Database, inviterUid: string, inviterName: string, roomCode: string, gameId: string, invitedUids: unknown[],
) {
  const targets = new Set<string>();
  for (const value of invitedUids) {
    if (typeof value !== "string") continue;
    const uid = value.trim();
    if (uid && uid !== inviterUid && uid.length <= 128) targets.add(uid);
    if (targets.size === 100) break;
  }
  if (!targets.size) return { created: 0, skipped: 0 };

  // JSON で一括バインドし、相互関係の確認と挿入の間に解除が割り込まないようにする。
  const recipients = JSON.stringify(Array.from(targets, uid => ({ uid, id: crypto.randomUUID() })));
  const now = Date.now();
  const [inserted] = await db.batch([
    db.prepare(`
      INSERT INTO invites
        (invite_id, invited_uid, inviter_uid, inviter_name, room_code, game_id, status, created_at)
      SELECT json_extract(value, '$.id'), json_extract(value, '$.uid'), ?2, ?3, ?4, ?5, 'unread', ?6
      FROM json_each(?1)
      WHERE EXISTS (SELECT 1 FROM follows WHERE owner_uid = ?2 AND friend_uid = json_extract(value, '$.uid'))
        AND EXISTS (SELECT 1 FROM follows WHERE owner_uid = json_extract(value, '$.uid') AND friend_uid = ?2)
      ON CONFLICT(invited_uid, inviter_uid, room_code) WHERE status = 'unread'
      DO UPDATE SET invite_id = excluded.invite_id, inviter_name = excluded.inviter_name,
                    game_id = excluded.game_id, created_at = excluded.created_at
    `).bind(recipients, inviterUid, inviterName.trim(), roomCode.trim().toUpperCase(), gameId.trim(), now),
    // 一度に全員分（最大2万件）を削除せず、期限切れの掃除は全体で1人分まで。
    // さらに各宛先の最古の期限切れ、なければ201件目を削除する。増えるのは各人最大1件。
    db.prepare(`
      DELETE FROM invites WHERE id IN (
        SELECT expired.id FROM json_each(?1) t
        CROSS JOIN invites sent ON sent.invite_id = json_extract(t.value, '$.id')
        CROSS JOIN invites expired ON expired.invited_uid = sent.invited_uid AND expired.created_at < ?2
        LIMIT ?3
      ) OR id IN (
        SELECT coalesce(
          (SELECT i.id FROM invites i WHERE i.invited_uid = sent.invited_uid AND i.created_at < ?2
           ORDER BY i.created_at, i.id LIMIT 1),
          (SELECT i.id FROM invites i WHERE i.invited_uid = sent.invited_uid
           ORDER BY i.created_at DESC, i.id DESC LIMIT 1 OFFSET ?3)
        ) FROM json_each(?1) t
        CROSS JOIN invites sent ON sent.invite_id = json_extract(t.value, '$.id')
      )
    `).bind(recipients, now - RETENTION_MS, MAX_PER_USER),
  ]);
  const created = inserted.meta.changes;
  return { created, skipped: targets.size - created };
}

export async function markInviteRead(db: D1Database, uid: string, inviteId: string) {
  await db.prepare(`
    UPDATE invites SET status = 'read', read_at = ?
    WHERE invited_uid = ? AND invite_id = ? AND status = 'unread'
  `).bind(Date.now(), uid, inviteId).run();
}
