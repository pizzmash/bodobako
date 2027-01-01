import type { PlayerCardStyle } from "@bodobako/shared";
import { BG_PATTERNS, PRESET_ACCENT_COLORS, getAllGames, getGameDefinition } from "@bodobako/shared";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { RoomSession } from "./RoomSession.js";
import { MAX_AVATAR_BYTES, validAvatar } from "./lib/avatar.js";
import * as invitesStore from "./lib/d1Invites.js";
import * as users from "./lib/d1UserStorage.js";
import { ROOM_AUTH_ERROR, verifyFirebaseToken } from "./lib/verifyFirebaseToken.js";

export { RoomSession };

// 4文字ルームコード生成
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateCode(): string {
  return Array.from({ length: 4 }, () =>
    CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  ).join("");
}

interface Env {
  ROOM_SESSION: DurableObjectNamespace;
  USER_DB: D1Database;
  FIREBASE_PROJECT_ID: string;
  USER_WRITES_DISABLED?: string;
}

const app = new Hono<{ Bindings: Env }>();

app.use("*", cors({ origin: "*" }));

// ---------------------------------------------------------------------------
// ヘルスチェック（Playwright E2E テスト用）
// ---------------------------------------------------------------------------
app.get("/health", (c) => c.json({ ok: true }));

// ---------------------------------------------------------------------------
// ルーム作成
// POST /rooms  body: { playerName, gameId, sessionToken, idToken? }
// ---------------------------------------------------------------------------
app.post("/rooms", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }

  if (typeof body !== "object" || body === null) {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }

  const { playerName, gameId, sessionToken, idToken } = body as Record<string, unknown>;

  if (typeof playerName !== "string" || !playerName.trim() || playerName.trim().length > 20) {
    return c.json({ error: "playerName は1〜20文字の文字列で入力してください" }, 400);
  }
  if (typeof gameId !== "string" || !gameId.trim()) {
    return c.json({ error: "gameId は必須です" }, 400);
  }
  if (typeof sessionToken !== "string" || !sessionToken.trim()) {
    return c.json({ error: "sessionToken は必須です" }, 400);
  }

  // gameId の存在確認
  if (!getGameDefinition(gameId)) {
    return c.json({ error: `不明なゲームID: ${gameId}` }, 400);
  }

  const trimmedPlayerName = playerName.trim();
  const trimmedGameId = gameId.trim();
  // ログイン情報を確認できないまま、ゲストとしてホストの席を作らない。
  let userId: string | undefined;
  if (idToken !== undefined) {
    if (typeof idToken !== "string" || !idToken) return c.json({ error: ROOM_AUTH_ERROR }, 401);
    const verified = await verifyFirebaseToken(idToken, c.env.FIREBASE_PROJECT_ID);
    if (!verified) return c.json({ error: ROOM_AUTH_ERROR }, 401);
    userId = verified.uid;
  }

  // 重複しないコードを生成（RoomSession の /exists で確認）
  let code: string;
  let attempts = 0;
  do {
    code = generateCode();
    if (attempts++ > 20) return c.json({ error: "ルームコード生成に失敗しました" }, 500);
    const stub = c.env.ROOM_SESSION.get(c.env.ROOM_SESSION.idFromName(code));
    const check = await stub.fetch(new Request("http://do/exists"));
    if (check.status === 404) break; // コードが未使用
  } while (true);

  const stub = c.env.ROOM_SESSION.get(c.env.ROOM_SESSION.idFromName(code));

  const initRes = await stub.fetch(new Request("http://do/init", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, gameId: trimmedGameId, playerName: trimmedPlayerName, sessionToken, userId }),
  }));

  if (!initRes.ok) {
    const err = await initRes.json<{ error: string }>();
    return c.json({ error: err.error }, initRes.status as 400 | 409 | 500);
  }

  const { playerId } = await initRes.json<{ playerId: string }>();

  return c.json({ code, playerId });
});

// ---------------------------------------------------------------------------
// WebSocket接続
// GET /rooms/:code/ws?sessionToken=...
// ---------------------------------------------------------------------------
app.get("/rooms/:code/ws", async (c) => {
  const code = c.req.param("code").toUpperCase();
  const sessionToken = c.req.query("sessionToken") ?? "";
  const resume = c.req.query("resume") === "1";

  const stub = c.env.ROOM_SESSION.get(c.env.ROOM_SESSION.idFromName(code));
  if (!resume) {
    const check = await stub.fetch(new Request("http://do/exists"));
    if (!check.ok) return c.json({ error: "ルームが見つかりません" }, 404);
  }

  // 再接続時には、ルーム自体が消えていても WebSocket で復帰不可を伝える。
  return stub.fetch(new Request(`http://do/ws?sessionToken=${encodeURIComponent(sessionToken)}${resume ? "&resume=1" : ""}`, {
    headers: c.req.raw.headers,
  }));
});

// ---------------------------------------------------------------------------
// ユーザープロフィール API（Firebase 認証必須）
// ---------------------------------------------------------------------------

const userApi = new Hono<{ Bindings: Env }>();
userApi.onError((_error, c) => {
  // 未登録 (404) と区別する。D1 のエラー本文や個人情報をログ・応答に含めない。
  c.header("Cache-Control", "no-store");
  return c.json({ error: "ユーザー情報を現在利用できません" }, 503);
});

// 移行時は旧版と新版の両方で更新を停止する。ルーム作成・WebSocket は対象外。
for (const path of ["/users/*", "/rooms/:code/invites"]) {
  userApi.use(path, bodyLimit({
    maxSize: MAX_AVATAR_BYTES + 8192, // multipart のヘッダー用に余裕を持たせる
    onError: c => c.json({ error: "リクエストが大きすぎます" }, 413),
  }));
  userApi.use(path, async (c, next) => {
    if (c.env.USER_WRITES_DISABLED === "1" && !["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      c.header("Cache-Control", "no-store");
      return c.json({ error: "メンテナンス中のためユーザー情報を更新できません" }, 503);
    }
    await next();
  });
}

userApi.get("/users/me", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const profile = await users.getProfile(c.env.USER_DB, verified.uid);
  if (!profile) return c.json({ error: "ユーザーが見つかりません" }, 404);
  return c.json(profile);
});

userApi.put("/users/me/avatar", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  if (!c.req.header("Content-Type")?.toLowerCase().startsWith("multipart/form-data")) {
    return c.json({ error: "multipart/form-data で送信してください" }, 400);
  }

  const form = await c.req.raw.formData().catch(() => null);
  const file: unknown = form?.get("avatar");
  if (!(file instanceof Blob) || form?.getAll("avatar").length !== 1) {
    return c.json({ error: "avatar フィールドに画像を1枚指定してください" }, 400);
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return c.json({ error: "画像は64KB以下にしてください" }, 400);
  }
  const data = await file.arrayBuffer();
  if (!validAvatar(new Uint8Array(data), file.type)) {
    return c.json({ error: "有効な JPEG、PNG、WebP を指定してください" }, 400);
  }

  const origin = new URL(c.req.url).origin;
  const avatarUrl = `${origin}/users/${encodeURIComponent(verified.uid)}/avatar?v=${crypto.randomUUID()}`;
  const saved = await users.putAvatar(c.env.USER_DB, verified.uid, data, file.type, avatarUrl);
  if (!saved) return c.json({ error: "ユーザーが見つかりません" }, 404);
  return c.json({ photoURL: avatarUrl });
});

userApi.delete("/users/me/avatar", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  // 削除後は検証済みの Google プロフィール画像に戻す。
  await users.deleteAvatar(c.env.USER_DB, verified.uid, verified.picture ?? "");
  return c.json({ ok: true });
});

userApi.get("/users/:uid/avatar", async (c) => {
  const uid = c.req.param("uid");
  const avatar = await users.getAvatar(c.env.USER_DB, uid);
  if (!avatar) return c.notFound();

  return new Response(avatar.data, {
    headers: {
      "Content-Type": avatar.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600",
    },
  });
});

userApi.put("/users/me", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }

  if (typeof body !== "object" || !body || Array.isArray(body)) {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }
  const { displayName, photoURL } = body as Record<string, unknown>;
  if (typeof displayName !== "string" || !displayName.trim() || displayName.trim().length > 20) {
    return c.json({ error: "displayName は1〜20文字で入力してください" }, 400);
  }

  if (photoURL !== undefined && (typeof photoURL !== "string" || photoURL.length > 2048 ||
      (photoURL && !/^(https?:\/\/|\/(?!\/))/.test(photoURL)))) {
    return c.json({ error: "photoURL が不正な値です" }, 400);
  }

  const profile = await users.upsertProfile(c.env.USER_DB, verified.uid, displayName.trim(), photoURL ?? "");
  return c.json(profile);
});

// カードスタイル更新
userApi.put("/users/me/card-style", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }

  if (typeof body !== "object" || !body || Array.isArray(body)) {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }
  const { accentColor, bgPattern } = body as Record<string, unknown>;

  if (accentColor !== undefined) {
    if (typeof accentColor !== "string" || !(PRESET_ACCENT_COLORS as readonly string[]).includes(accentColor)) {
      return c.json({ error: "accentColor が不正な値です" }, 400);
    }
  }
  if (bgPattern !== undefined) {
    if (typeof bgPattern !== "string" || !(BG_PATTERNS as readonly string[]).includes(bgPattern)) {
      return c.json({ error: "bgPattern が不正な値です" }, 400);
    }
  }

  const cardStyle: PlayerCardStyle = {
    ...(accentColor !== undefined ? { accentColor } : {}),
    ...(bgPattern !== undefined ? { bgPattern: bgPattern as import("@bodobako/shared").BgPattern } : {}),
  };

  const profile = await users.updateSetting(c.env.USER_DB, verified.uid, "card_style", cardStyle);
  if (!profile) return c.json({ error: "ユーザーが見つかりません" }, 404);
  return c.json({ cardStyle: profile.cardStyle });
});

// お気に入りゲーム更新
userApi.put("/users/me/favorites", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }

  if (typeof body !== "object" || !body || Array.isArray(body)) {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }
  const { gameIds } = body as Record<string, unknown>;
  if (!Array.isArray(gameIds) || !gameIds.every((id) => typeof id === "string")) {
    return c.json({ error: "gameIds は文字列の配列で指定してください" }, 400);
  }

  const validIds = new Set(getAllGames().map((g) => g.id));
  if (gameIds.some((id) => !validIds.has(id))) {
    return c.json({ error: "無効なゲームIDが含まれています" }, 400);
  }

  const profile = await users.updateSetting(c.env.USER_DB, verified.uid, "favorite_games", [...new Set(gameIds)]);
  if (!profile) return c.json({ error: "ユーザーが見つかりません" }, 404);
  return c.json({ favoriteGames: profile.favoriteGames ?? [] });
});

// ---------------------------------------------------------------------------
// フレンド API（Firebase 認証必須）
// ---------------------------------------------------------------------------

// ユーザープロフィール取得（公開情報）
userApi.get("/users/:uid/profile", async (c) => {
  const uid = c.req.param("uid");
  if (!uid) return c.json({ error: "uid は必須です" }, 400);

  const profile = await users.getPublicProfile(c.env.USER_DB, uid);
  if (!profile) return c.json({ error: "ユーザーが見つかりません" }, 404);
  return c.json(profile);
});

// フレンドコードでユーザー検索
userApi.get("/users/search", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const rawCode = (c.req.query("friendCode") ?? "").replace(/-/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(rawCode)) return c.json({ error: "フレンドコードは8文字で入力してください" }, 400);

  const profile = await users.getProfileByFriendCode(c.env.USER_DB, rawCode);
  if (!profile) return c.json({ error: "ユーザーが見つかりません" }, 404);
  return c.json(profile);
});

// フレンド追加
userApi.post("/users/me/friends", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }
  if (typeof body !== "object" || !body || Array.isArray(body)) {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }
  const { friendCode } = body as Record<string, unknown>;
  if (typeof friendCode !== "string") return c.json({ error: "friendCode は必須です" }, 400);

  const rawCode = friendCode.replace(/-/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(rawCode)) return c.json({ error: "フレンドコードは8文字で入力してください" }, 400);

  const friend = await users.getProfileByFriendCode(c.env.USER_DB, rawCode);
  if (!friend) return c.json({ error: "ユーザーが見つかりません" }, 404);
  if (friend.uid === verified.uid) return c.json({ error: "自分自身をフレンドに追加できません" }, 400);

  const result = await users.addFollow(c.env.USER_DB, verified.uid, friend.uid);
  if (result === "missing") return c.json({ error: "ユーザーが見つかりません" }, 404);
  if (result === "exists") return c.json({ error: "すでにフレンドです" }, 409);
  return c.json(friend);
});

// UID指定でフレンド申請（自分 -> 相手）
userApi.post("/users/me/friend-requests/:uid", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const friendUid = c.req.param("uid");
  if (!friendUid) return c.json({ error: "uid は必須です" }, 400);
  if (friendUid === verified.uid) return c.json({ error: "自分自身には申請できません" }, 400);

  const friendProfile = await users.getProfile(c.env.USER_DB, friendUid);
  if (!friendProfile) return c.json({ error: "ユーザーが見つかりません" }, 404);

  const result = await users.addFollow(c.env.USER_DB, verified.uid, friendUid);
  if (result === "missing") return c.json({ error: "ユーザーが見つかりません" }, 404);
  if (result === "exists") return c.json({ ok: true });
  return c.json(friendProfile);
});

// フレンド一覧取得
userApi.get("/users/me/friends", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const friends = await users.getFollowing(c.env.USER_DB, verified.uid);
  return c.json(friends);
});

// 招待一覧取得（既定: unread）
userApi.get("/users/me/invites", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const statusParam = c.req.query("status") ?? "unread";
  const statusFilter = statusParam === "all" ? "all" : "unread";
  const invites = await invitesStore.getInvites(c.env.USER_DB, verified.uid, statusFilter);

  // ルームの生存確認は同じコードにつき一度。全件同時に接続しない。
  const codes = [...new Set(invites.map(invite => invite.roomCode))];
  const active = new Set<string>();
  for (let i = 0; i < codes.length; i += 6) {
    await Promise.all(codes.slice(i, i + 6).map(async code => {
      try {
        const roomStub = c.env.ROOM_SESSION.get(c.env.ROOM_SESSION.idFromName(code));
        const response = await roomStub.fetch(new Request("http://do/info"));
        await response.body?.cancel();
        if (response.ok) active.add(code);
      } catch {
        // 取得できなかったルームの招待だけを表示対象から外す。
      }
    }));
  }
  return c.json(invites.filter(invite => active.has(invite.roomCode)));
});

// 招待既読化
userApi.post("/users/me/invites/:inviteId/read", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const inviteId = c.req.param("inviteId");
  if (!inviteId) return c.json({ error: "inviteId は必須です" }, 400);

  await invitesStore.markInviteRead(c.env.USER_DB, verified.uid, inviteId);
  return c.json({ ok: true });
});

// ルーム作成後のフレンド招待（Firebase 認証必須）
userApi.post("/rooms/:code/invites", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }

  if (typeof body !== "object" || body === null) {
    return c.json({ error: "リクエストボディが不正です" }, 400);
  }

  const { invitedUids } = body as Record<string, unknown>;
  if (!Array.isArray(invitedUids)) {
    return c.json({ error: "invitedUids は配列で指定してください" }, 400);
  }

  const code = c.req.param("code").toUpperCase();
  const roomStub = c.env.ROOM_SESSION.get(c.env.ROOM_SESSION.idFromName(code));
  const metaRes = await roomStub.fetch(
    new Request(`http://do/invite-meta?uid=${encodeURIComponent(verified.uid)}`)
  );
  if (!metaRes.ok) {
    if (metaRes.status === 404) return c.json({ error: "ルームが見つかりません" }, 404);
    if (metaRes.status === 403) return c.json({ error: "このルームの参加者のみ招待できます" }, 403);
    return c.json({ error: "招待の作成に失敗しました" }, 400);
  }

  const roomMeta = await metaRes.json<{
    status: "waiting" | "playing" | "finished";
    gameId: string;
    inviterName: string;
    isHost: boolean;
  }>();
  if (!roomMeta.isHost) {
    return c.json({ error: "ホストのみ招待できます" }, 403);
  }
  if (roomMeta.status !== "waiting") {
    return c.json({ error: "待機中のルームでのみ招待できます" }, 409);
  }

  const result = await invitesStore.addInvites(
    c.env.USER_DB,
    verified.uid,
    roomMeta.inviterName,
    code,
    roomMeta.gameId,
    invitedUids,
  );
  return c.json(result);
});

// フォロワー一覧取得
userApi.get("/users/me/followers", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const followers = await users.getFollowers(c.env.USER_DB, verified.uid);
  return c.json(followers);
});

// フレンド削除
userApi.delete("/users/me/friends/:uid", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const friendUid = c.req.param("uid");
  await users.removeFollow(c.env.USER_DB, verified.uid, friendUid);
  return c.json({ ok: true });
});

// フレンド削除（相互）
userApi.delete("/users/me/friends/:uid/mutual", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const friendUid = c.req.param("uid");
  await users.removeFollow(c.env.USER_DB, verified.uid, friendUid, true);
  return c.json({ ok: true });
});

// 申請取り下げ（自分 -> 相手 の一方向解除）
userApi.delete("/users/me/friend-requests/:uid", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const targetUid = c.req.param("uid");
  await users.removeFollow(c.env.USER_DB, verified.uid, targetUid);
  return c.json({ ok: true });
});

// 申請承認（自分 -> 申請者 を追加して相互化）
userApi.post("/users/me/friend-requests/:uid/approve", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const requesterUid = c.req.param("uid");
  if (requesterUid === verified.uid) return c.json({ error: "自分自身には申請できません" }, 400);
  const requesterProfile = await users.getProfile(c.env.USER_DB, requesterUid);
  if (!requesterProfile) return c.json({ error: "ユーザーが見つかりません" }, 404);

  const result = await users.addFollow(c.env.USER_DB, verified.uid, requesterUid, true);
  if (result === "missing") return c.json({ error: "申請が見つかりません" }, 404);
  if (result === "exists") return c.json({ ok: true });
  return c.json(requesterProfile);
});

// 申請拒否（申請者 -> 自分 の一方向解除）
userApi.post("/users/me/friend-requests/:uid/reject", async (c) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return c.json({ error: "認証が必要です" }, 401);

  const verified = await verifyFirebaseToken(token, c.env.FIREBASE_PROJECT_ID);
  if (!verified) return c.json({ error: "認証トークンが無効です" }, 401);

  const requesterUid = c.req.param("uid");
  await users.removeFollow(c.env.USER_DB, requesterUid, verified.uid);
  return c.json({ ok: true });
});

app.route("/", userApi);

// ---------------------------------------------------------------------------
// 管理API
// ---------------------------------------------------------------------------

app.get("/admin/api/rooms/:code", async (c) => {
  const code = c.req.param("code").toUpperCase();
  const doId = c.env.ROOM_SESSION.idFromName(code);
  const stub = c.env.ROOM_SESSION.get(doId);
  const res = await stub.fetch(new Request("http://do/info"));
  if (!res.ok) return c.json({ error: "ルームが見つかりません" }, 404);
  return c.json(await res.json());
});

export default app;
