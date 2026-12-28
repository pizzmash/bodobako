import { SELF } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as firebase from "../lib/verifyFirebaseToken.js";
import { connectWs, createRoom, sendMsg } from "./roomHarness";

afterEach(() => { vi.restoreAllMocks(); });

function createAsUser() {
  return SELF.fetch("http://example.com/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playerName: "海", gameId: "aiuebattle", sessionToken: crypto.randomUUID(), idToken: "test-token",
    }),
  });
}

describe("部屋のプロフィール", () => {
  it("後から参加したゲストは、ホストのユーザーIDから画像とカード設定を取得できる", async () => {
    const uid = crypto.randomUUID();
    vi.spyOn(firebase, "verifyFirebaseToken").mockResolvedValue({ uid });
    const profile = { displayName: "海", photoURL: "/host.webp" };
    const cardStyle = { accentColor: "#10b981", bgPattern: "dots" };
    const headers = { Authorization: "Bearer test-token", "Content-Type": "application/json" };
    for (const [path, data] of [["", profile], ["/card-style", cardStyle]] as const) {
      const res = await SELF.fetch(`http://example.com/users/me${path}`, {
        method: "PUT", headers, body: JSON.stringify(data),
      });
      expect(res.status).toBe(200);
    }

    const created = await createAsUser();
    const { code, playerId } = await created.json<{ code: string; playerId: string }>();
    const sessionToken = crypto.randomUUID();
    const { ws, queue } = await connectWs(code, sessionToken);
    try {
      const joined = await sendMsg(ws, queue, {
        type: "room:join", reqId: "join", roomCode: code, playerName: "空", sessionToken,
      });
      const host = { id: playerId, name: "海", userId: uid };
      const room = { hostId: playerId, players: [host, { id: expect.any(String), name: "空" }] };
      expect(joined).toMatchObject({ ok: true, data: { room } });
      expect(await queue.nextOfType("room:updated")).toMatchObject({ room });
      const res = await SELF.fetch(`http://example.com/users/${uid}/profile`);
      expect(await res.json()).toEqual({ uid, ...profile, cardStyle });
    } finally {
      ws.close();
    }
  });

  it("認証できない場合はゲストとして部屋を作成しない", async () => {
    expect((await createAsUser()).status).toBe(401);
  });

  it("認証できない場合は席を作らず、同じ接続でゲストとして参加し直せる", async () => {
    const { code } = await createRoom();
    const sessionToken = crypto.randomUUID();
    const { ws, queue } = await connectWs(code, sessionToken);
    const join = { type: "room:join", reqId: "join", roomCode: code, playerName: "空", sessionToken };
    try {
      const failed = await sendMsg(ws, queue, { ...join, idToken: "invalid" });
      expect(failed).toMatchObject({ ok: false, error: expect.stringContaining("ログイン") });
      const guest = await sendMsg(ws, queue, { ...join, reqId: "guest" });
      expect(guest).toMatchObject({ ok: true, data: { room: { players: [{ name: "Alice" }, { name: "空" }] } } });
    } finally {
      ws.close();
    }
  });
});
