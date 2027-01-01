import { env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addInvites, getInvites, markInviteRead } from "../lib/d1Invites.js";
import { addFollow, upsertProfile } from "../lib/d1UserStorage.js";

const db = env.USER_DB;

async function register() {
  const uid = crypto.randomUUID();
  await upsertProfile(db, uid, "海", "");
  return uid;
}

async function pair() {
  const inviter = await register();
  const invited = await register();
  await addFollow(db, inviter, invited);
  await addFollow(db, invited, inviter);
  return { inviter, invited };
}

afterEach(() => { vi.restoreAllMocks(); });

describe("D1 の招待", () => {
  it("相互フォローだけを招待し、自己・空・重複を除いて片方向や未登録は skipped に数える", async () => {
    const { inviter, invited } = await pair();
    const outgoing = await register();
    const incoming = await register();
    await addFollow(db, inviter, outgoing);
    await addFollow(db, incoming, inviter);
    const result = await addInvites(db, inviter, " 海 ", " abcd ", " nana ", [
      inviter, invited, " " + invited, "", null, 0, outgoing, incoming, await register(), "missing",
    ]);
    expect(result).toEqual({ created: 1, skipped: 4 });
    expect(await getInvites(db, outgoing, "all")).toEqual([]);
    expect(await getInvites(db, incoming, "all")).toEqual([]);
    expect(await getInvites(db, invited, "unread")).toEqual([{
      inviterUid: inviter, inviterName: "海", roomCode: "ABCD", gameId: "nana",
      status: "unread", readAt: null, inviteId: expect.any(String), createdAt: expect.any(Number),
    }]);
  });

  it("同時送信を一件にまとめ、本人だけが既読化でき、既読後の再招待は新規になる", async () => {
    const { inviter, invited } = await pair();
    const send = () => addInvites(db, inviter, "海", "ABCD", "nana", [invited]);
    await Promise.all([send(), send(), send()]);
    const invites = await getInvites(db, invited, "all");
    expect(invites).toHaveLength(1);
    const { inviteId } = invites[0];
    await markInviteRead(db, inviter, inviteId);
    expect(await getInvites(db, invited, "unread")).toEqual(invites);
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    await markInviteRead(db, invited, inviteId);
    clock.mockReturnValue(now + 100);
    await markInviteRead(db, invited, inviteId);
    expect(await getInvites(db, invited, "unread")).toEqual([]);
    await send();
    expect(await getInvites(db, invited, "all")).toMatchObject([
      { status: "unread", readAt: null }, { inviteId, status: "read", readAt: now },
    ]);
  });

  it("1時間ちょうどまで表示し、期限を過ぎた行は次の受信時に削除する", async () => {
    const { inviter, invited } = await pair();
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    await addInvites(db, inviter, "海", "ABCD", "nana", [invited]);
    clock.mockReturnValue(now + 3_600_000);
    expect(await getInvites(db, invited, "all")).toHaveLength(1);
    clock.mockReturnValue(now + 3_600_001);
    expect(await getInvites(db, invited, "all")).toEqual([]);
    await addInvites(db, inviter, "海", "DEFG", "nana", [invited]);
    const rows = await db.prepare("SELECT room_code FROM invites WHERE invited_uid = ?").bind(invited).all();
    expect(rows.results).toEqual([{ room_code: "DEFG" }]);
  });

  it("期限切れが集中しても1回の削除を抑え、各人200件以内で有効な招待だけを表示する", async () => {
    const inviter = await register();
    const targets = await Promise.all([register(), register(), register()]);
    for (const uid of targets) {
      await addFollow(db, inviter, uid);
      await addFollow(db, uid, inviter);
      await db.prepare(`
        INSERT INTO invites (invite_id, invited_uid, inviter_uid, inviter_name, room_code, game_id, status, created_at)
        SELECT ?1 || key, ?1, ?2, '海', value, 'nana', 'unread', key FROM json_each(?3)
      `).bind(uid, inviter, JSON.stringify(Array.from({ length: 200 }, (_, i) => String(i)))).run();
    }
    for (const code of ["NEXT", "LAST"]) {
      expect(await addInvites(db, inviter, "海", code, "nana", targets)).toEqual({ created: 3, skipped: 0 });
      for (const uid of targets) {
        const visible = await getInvites(db, uid, "all");
        expect(visible.map(row => row.roomCode)).toEqual(code === "NEXT" ? ["NEXT"] : ["LAST", "NEXT"]);
      }
      const { results } = await db.prepare(`
        SELECT COUNT(*) AS n FROM invites WHERE invited_uid IN (SELECT value FROM json_each(?))
        GROUP BY invited_uid
      `).bind(JSON.stringify(targets)).all<{ n: number }>();
      expect(results.every(row => row.n <= 200)).toBe(true);
      // 各回に積み残しを整理しつつ、全員分を一度に削除しない。
      const remaining = results.reduce((total, row) => total + row.n, 0);
      expect(remaining).toBeGreaterThanOrEqual(code === "NEXT" ? 400 : 200);
      expect(remaining).toBeLessThanOrEqual(code === "NEXT" ? 403 : 206);
    }
  });

  it("送信は先頭100人、表示は新着50件、保持は受信者ごとに200件", async () => {
    const { inviter, invited } = await pair();
    const others = Array.from({ length: 100 }, () => crypto.randomUUID());
    expect(await addInvites(db, inviter, "海", "LAST", "nana", [...others, invited]))
      .toEqual({ created: 0, skipped: 100 });
    const now = Date.now();
    const uids = [invited, await register()];
    await addFollow(db, inviter, uids[1]);
    await addFollow(db, uids[1], inviter);
    for (const uid of uids) {
      await db.prepare(`
        INSERT INTO invites (invite_id, invited_uid, inviter_uid, inviter_name, room_code, game_id, status, created_at)
        SELECT ?1 || key, ?1, ?2, '海', value, 'nana', 'unread', ?3 + key FROM json_each(?4)
      `).bind(uid, inviter, now - 200, JSON.stringify(Array.from({ length: 200 }, (_, i) => String(i)))).run();
    }
    expect(await addInvites(db, inviter, "海", "NEXT", "nana", uids)).toEqual({ created: 2, skipped: 0 });
    for (const uid of uids) {
      const recent = await getInvites(db, uid, "all");
      expect(recent).toHaveLength(50);
      expect(recent[0].roomCode).toBe("NEXT");
      expect(recent[49].roomCode).toBe("151");
      const row = await db.prepare("SELECT COUNT(*) AS count, MIN(created_at) AS earliest FROM invites WHERE invited_uid = ?")
        .bind(uid).first();
      expect(row).toEqual({ count: 200, earliest: now - 199 });
    }
  });
});
