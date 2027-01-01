import { env } from "cloudflare:test";
import { expect, it, vi } from "vitest";
import { addInvites, getInvites } from "../lib/d1Invites.js";
import * as users from "../lib/d1UserStorage.js";

it("プロフィール・フレンド・招待は索引から取得し、一覧や一斉送信の SQL は人数分発行しない", async () => {
  const db = env.USER_DB;
  const a = crypto.randomUUID();
  const peers = [crypto.randomUUID(), crypto.randomUUID()];
  const prepare = db.prepare.bind(db);
  const spy = vi.spyOn(db, "prepare");
  try {
    const user = await users.upsertProfile(db, a, "海", "");
    for (const uid of peers) {
      await users.upsertProfile(db, uid, "空", "");
      await users.addFollow(db, a, uid);
      await users.addFollow(db, uid, a);
    }
    await users.getProfileByFriendCode(db, user.friendCode);
    await users.getPublicProfile(db, a);
    await users.getAvatar(db, a);
    const before = spy.mock.calls.length;
    await users.getFollowing(db, a);
    await users.getFollowers(db, a);
    expect(spy.mock.calls).toHaveLength(before + 2);
    await addInvites(db, a, "海", "ABCD", "nana", peers);
    expect(spy.mock.calls).toHaveLength(before + 4);
    await getInvites(db, peers[0], "unread");
    await getInvites(db, peers[0], "all");

    for (const sql of new Set(spy.mock.calls.map(([statement]) => statement))) {
      const args = sql.match(/\?\d*/g) ?? [];
      const length = Math.max(0, ...args.map((arg, i) => Number(arg.slice(1)) || i + 1));
      const plan = await prepare("EXPLAIN QUERY PLAN " + sql).bind(...Array(length).fill(null))
        .all<{ detail: string }>();
      const scans = plan.results.filter(({ detail }) =>
        detail.startsWith("SCAN ") && !detail.includes("VIRTUAL TABLE") && !detail.includes("CONSTANT"));
      expect(scans, sql).toEqual([]);
    }
  } finally {
    spy.mockRestore();
  }
});
