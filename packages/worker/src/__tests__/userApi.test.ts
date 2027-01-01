import { env, SELF } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../index.js";
import * as users from "../lib/d1UserStorage.js";
import * as firebase from "../lib/verifyFirebaseToken.js";
import { connectWs, sendMsg } from "./roomHarness.js";

const db = env.USER_DB;
const picture = "https://example.org/google.jpg";
const style = { accentColor: "#10b981", bgPattern: "dots" };

beforeEach(() => {
  vi.spyOn(firebase, "verifyFirebaseToken").mockImplementation(async token =>
    token === "invalid" ? null : { uid: token, picture });
});
afterEach(() => { vi.restoreAllMocks(); });

function api(uid: string, path = "/users/me", method = "GET", body?: unknown) {
  return SELF.fetch("https://example.org" + path, {
    method,
    headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function register(displayName = "海") {
  const uid = crypto.randomUUID();
  const response = await api(uid, "/users/me", "PUT", { displayName });
  expect(response.status).toBe(200);
  return response.json<Awaited<ReturnType<typeof users.upsertProfile>>>();
}

describe("D1 プロフィール", () => {
  it("同一UIDの同時登録でもコードは一意で、名前と設定の同時更新は別の列を消さない", async () => {
    const uid = crypto.randomUUID();
    const results = await Promise.all(Array.from({ length: 5 }, async () => {
      const res = await api(uid, "/users/me", "PUT", { displayName: " 海 ", uid: "other", friendCode: "AAAAAAAA" });
      return res.json<{ friendCode: string; createdAt: number }>();
    }));
    expect(new Set(results.map(r => r.friendCode)).size).toBe(1);
    const { friendCode, createdAt } = results[0];
    expect(friendCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const updates = await Promise.all([
      api(uid, "/users/me", "PUT", { displayName: " 空 ", photoURL: picture }),
      api(uid, "/users/me/card-style", "PUT", style),
      api(uid, "/users/me/favorites", "PUT", { gameIds: ["nana", "coyote", "nana"] }),
    ]);
    expect(updates.map(r => r.status)).toEqual([200, 200, 200]);
    const expected = { uid, displayName: "空", photoURL: picture, cardStyle: style };
    const profile = await (await api(uid)).json();
    expect(profile).toEqual({
      ...expected, friendCode, favoriteGames: ["nana", "coyote"], createdAt, updatedAt: expect.any(Number),
    });
    expect(await (await api(uid, "/users/me", "PUT", { displayName: "空", photoURL: "/another" })).json()).toEqual(profile);
    expect(await (await SELF.fetch(`https://example.org/users/${uid}/profile`)).json()).toEqual(expected);
    expect(await (await api(uid, "/users/me/card-style", "PUT", {})).json()).toEqual({ cardStyle: {} });
    expect(await (await api(uid, "/users/me/favorites", "PUT", { gameIds: [] })).json()).toEqual({ favoriteGames: [] });
  });

  it("コード衝突を再抽選し、大文字小文字を区別せず重複を拒否する", async () => {
    const first = await register();
    const code = first.friendCode;
    const indexes = Array.from(code, ch => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".indexOf(ch));
    vi.spyOn(crypto, "getRandomValues").mockReturnValueOnce(new Uint8Array(indexes));
    const second = await users.upsertProfile(db, crypto.randomUUID(), "空", "");
    expect(second.friendCode).not.toBe(code);
    await expect(db.prepare("UPDATE users SET friend_code = ? WHERE uid = ?")
      .bind(code.toLowerCase(), second.uid).run()).rejects.toThrow(/UNIQUE/);
    const input = code.slice(0, 4) + "-" + code.slice(4);
    expect(await (await api(second.uid, `/users/search?friendCode=${input.toLowerCase()}`)).json()).toEqual(first);
    expect((await api(second.uid, "/users/search?friendCode=bad")).status).toBe(400);
  });

  it("移行前の別コードからも本人を検索・フォローでき、新規ユーザーに再発行されない", async () => {
    const first = await register();
    const alias = "ABCD2345";
    const createAlias = db.prepare("INSERT INTO friend_code_aliases (code, uid) VALUES (?, ?)");
    await createAlias.bind(alias, first.uid).run();
    const indexes = Array.from(alias, ch => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".indexOf(ch));
    const random = vi.spyOn(crypto, "getRandomValues");
    random.mockReturnValueOnce(new Uint8Array(indexes));
    const second = await users.upsertProfile(db, crypto.randomUUID(), "空", "");
    expect(second.friendCode).not.toBe(alias);
    expect(await (await api(second.uid, "/users/search?friendCode=abcd-2345")).json()).toEqual(first);
    expect((await api(second.uid, "/users/me/friends", "POST", { friendCode: alias })).status).toBe(200);
    expect(await users.getFollowing(db, second.uid)).toEqual([first]);
    random.mockReturnValueOnce(new Uint8Array(indexes));
    expect(await users.upsertProfile(db, second.uid, "風", "")).toMatchObject({
      displayName: "風", friendCode: second.friendCode,
    });
    await expect(createAlias.bind(first.friendCode.toLowerCase(), second.uid).run()).rejects.toThrow(/reserved/);
    await expect(db.prepare("UPDATE friend_code_aliases SET code = ? WHERE code = ?")
      .bind(second.friendCode, alias).run()).rejects.toThrow(/reserved/);
    await expect(db.prepare("UPDATE users SET friend_code = ? WHERE uid = ?")
      .bind(alias.toLowerCase(), second.uid).run()).rejects.toThrow(/reserved/);
    await expect(db.prepare("INSERT INTO users (uid, display_name, friend_code, photo_url, created_at, updated_at) " +
      "VALUES (?, 'test', ?, '', 1, 1)").bind(crypto.randomUUID(), alias).run()).rejects.toThrow(/reserved/);
  });

  it.each([
    ["/users/me", null], ["/users/me", { displayName: " " }],
    ["/users/me", { displayName: "海".repeat(21) }],
    ["/users/me", { displayName: "海", photoURL: "javascript:void(0)" }],
    ["/users/me/card-style", []], ["/users/me/card-style", { accentColor: "#123456" }],
    ["/users/me/card-style", { bgPattern: "invalid" }],
    ["/users/me/favorites", { gameIds: ["invalid"] }], ["/users/me/favorites", { gameIds: [123] }],
  ])("不正な %s の入力を拒否する (%#)", async (path, body) => {
    expect((await api("invalid", path, "PUT", body)).status).toBe(401);
    expect((await api(crypto.randomUUID(), path, "PUT", body)).status).toBe(400);
  });
});

describe("フレンド", () => {
  it("コードによる申請・競合・承認・片方向の解除・相互解除を両側から確認する", async () => {
    const a = await register();
    const b = await register("空");
    const add = (friendCode: string) => api(a.uid, "/users/me/friends", "POST", { friendCode });
    const approve = () => api(b.uid, "/users/me/friend-requests/" + a.uid + "/approve", "POST");
    const friends = async (uid: string) => (await api(uid, "/users/me/friends")).json();
    const followers = async (uid: string) => (await api(uid, "/users/me/followers")).json();
    expect((await add(a.friendCode)).status).toBe(400);
    expect((await approve()).status).toBe(404);
    const sends = await Promise.all([add(b.friendCode), add(b.friendCode)]);
    expect(sends.map(r => r.status).sort()).toEqual([200, 409]);
    expect(await friends(a.uid)).toEqual([b]);
    expect(await followers(b.uid)).toEqual([{ ...a, isFollowing: false }]);
    expect(await (await approve()).json()).toEqual(a);
    expect(await (await approve()).json()).toEqual({ ok: true });
    expect(await followers(a.uid)).toEqual([{ ...b, isFollowing: true }]);
    expect(await followers(b.uid)).toEqual([{ ...a, isFollowing: true }]);
    await api(a.uid, "/users/me/friends/" + b.uid, "DELETE");
    expect(await friends(a.uid)).toEqual([]);
    expect(await followers(a.uid)).toEqual([{ ...b, isFollowing: false }]);
    await add(b.friendCode);
    await api(b.uid, "/users/me/friends/" + a.uid + "/mutual", "DELETE");
    expect(await followers(a.uid)).toEqual([]);
    expect(await followers(b.uid)).toEqual([]);
  });

  it("UID申請を再送・拒否・取り下げしても他の申請は残る", async () => {
    const a = await register();
    const b = await register("空");
    const c = await register("陸");
    const path = "/users/me/friend-requests/";
    expect((await api(a.uid, path + a.uid, "POST")).status).toBe(400);
    expect((await api(a.uid, path + "unknown", "POST")).status).toBe(404);
    expect(await (await api(a.uid, path + b.uid, "POST")).json()).toEqual(b);
    expect(await (await api(a.uid, path + b.uid, "POST")).json()).toEqual({ ok: true });
    await api(a.uid, path + c.uid, "POST");
    expect(await users.getFollowing(db, a.uid)).toEqual([c, b]);
    await api(b.uid, path + a.uid + "/reject", "POST");
    expect(await users.getFollowing(db, a.uid)).toEqual([c]);
    await api(a.uid, path + c.uid, "DELETE");
    expect(await users.getFollowing(db, a.uid)).toEqual([]);
  });
});

it("D1 が読めないときは 503 を返し、認証済みホストの対戦は開始できる", async () => {
  const unavailable = { ...env, USER_DB: { prepare() { throw new Error("D1 unavailable"); } } };
  const uid = crypto.randomUUID();
  for (const path of ["/users/me", "/users/me/invites", "/users/me/friends", `/users/${uid}/profile`, `/users/${uid}/avatar`]) {
    const res = await app.request(path, { headers: { Authorization: "Bearer " + uid } }, unavailable);
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "ユーザー情報を現在利用できません" });
  }
  const sessionToken = crypto.randomUUID();
  const created = await app.request("/rooms", {
    method: "POST", body: JSON.stringify({ playerName: "海", gameId: "nana", sessionToken, idToken: uid }),
  }, unavailable);
  expect(created.status).toBe(200);
  const { code } = await created.json<{ code: string }>();
  const host = await connectWs(code, sessionToken);
  const token = crypto.randomUUID();
  const guest = await connectWs(code, token);
  try {
    const join = await sendMsg(guest.ws, guest.queue, {
      type: "room:join", reqId: "join", roomCode: code, playerName: "空", sessionToken: token,
    });
    expect(join).toMatchObject({ ok: true, data: { room: { players: [{ userId: uid }, { name: "空" }] } } });
    host.ws.send(JSON.stringify({ type: "game:start" }));
    await guest.queue.nextOfType("game:started");
  } finally {
    host.ws.close();
    guest.ws.close();
  }
});

it("待機中のホストだけが相互フレンドを招待でき、公開中のルームに限って受信できる", async () => {
  const a = await register();
  const b = await register("空");
  await users.addFollow(db, a.uid, b.uid);
  await users.addFollow(db, b.uid, a.uid);
  const sessionToken = crypto.randomUUID();
  const created = await api(a.uid, "/rooms", "POST", {
    playerName: "海", gameId: "nana", sessionToken, idToken: a.uid,
  });
  const { code } = await created.json<{ code: string }>();
  const invite = (uid: string) => api(uid, `/rooms/${code}/invites`, "POST", { invitedUids: [b.uid] });
  expect((await invite(b.uid)).status).toBe(403);
  expect(await (await invite(a.uid)).json()).toEqual({ created: 1, skipped: 0 });
  const inbox = () => api(b.uid, "/users/me/invites");
  const invites = await (await inbox()).json<{ inviteId: string }[]>();
  expect(invites).toMatchObject([{ roomCode: code, inviterUid: a.uid, inviterName: "海", status: "unread" }]);
  const readPath = `/users/me/invites/${invites[0].inviteId}/read`;
  await api(a.uid, readPath, "POST");
  expect(await (await inbox()).json()).toEqual(invites);
  await api(b.uid, readPath, "POST");
  expect(await (await inbox()).json()).toEqual([]);
  expect(await (await api(b.uid, "/users/me/invites?status=all")).json()).toMatchObject([{ status: "read" }]);
  const host = await connectWs(code, sessionToken);
  const token = crypto.randomUUID();
  const guest = await connectWs(code, token);
  try {
    const joined = await sendMsg(guest.ws, guest.queue, {
      type: "room:join", reqId: "join", roomCode: code, playerName: "空", sessionToken: token, idToken: b.uid,
    });
    expect(joined).toMatchObject({ ok: true });
    expect((await invite(b.uid)).status).toBe(403);
    host.ws.send(JSON.stringify({ type: "game:start" }));
    await guest.queue.nextOfType("game:started");
    expect((await invite(a.uid)).status).toBe(409);
  } finally {
    host.ws.close();
    guest.ws.close();
  }
});
