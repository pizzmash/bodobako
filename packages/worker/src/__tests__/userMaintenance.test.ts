import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../index.js";

describe("ユーザーデータの移行中", () => {
  const maintenance = { ...env, USER_WRITES_DISABLED: "1" };

  it.each([
    ["PUT", "/users/me"],
    ["PUT", "/users/me/avatar"],
    ["DELETE", "/users/me/avatar"],
    ["PUT", "/users/me/card-style"],
    ["PUT", "/users/me/favorites"],
    ["POST", "/users/me/friends"],
    ["DELETE", "/users/me/friends/other/mutual"],
    ["POST", "/users/me/friend-requests/other/approve"],
    ["POST", "/users/me/invites/id/read"],
    ["POST", "/rooms/ABCD/invites"],
  ])("%s %s を保存前に停止する", async (method, path) => {
    const res = await app.request(path, { method }, maintenance);
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect((await app.request(path, { method }, env)).status).toBe(401);
  });

  it("読み取りとルーム作成は停止しない", async () => {
    expect((await app.request("/users/unknown/profile", {}, maintenance)).status).toBe(404);
    const res = await app.request("/rooms", {
      method: "POST",
      body: JSON.stringify({
        playerName: "海", gameId: "nana", sessionToken: crypto.randomUUID(),
      }),
    }, maintenance);
    expect(res.status).toBe(200);
  });
});
