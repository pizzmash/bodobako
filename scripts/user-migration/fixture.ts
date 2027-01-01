import { createCanvas } from "@napi-rs/canvas";
import { createHash } from "node:crypto";
import { strict as assert } from "node:assert";
import type { RequestApi } from "./common.js";

const now = 123456789;
export function objects() {
  const data = new Map<string, Buffer>();
  const json = (key: string, obj: object) => data.set(key, Buffer.from(JSON.stringify(obj)));
  for (const [uid, friendCode] of [["a", "ABCD2345"], ["b", "BCDE3456"], ["c", "CDEF4567"]]) {
    json(`users/${uid}/profile.json`, {
      uid, friendCode, displayName: "テスト ' " + uid, createdAt: now, updatedAt: now + 1,
      photoURL: uid === "a" ? "https://example.invalid/users/a/avatar?v=7" : "",
      ...(uid === "a" ? { cardStyle: { bgPattern: "dots" }, favoriteGames: ["nana", "old-id"] } : {}),
    });
    data.set("friendcodes/" + friendCode, Buffer.from(uid));
  }
  data.set("users/a/avatar", createCanvas(128, 128).toBuffer("image/jpeg", 85));
  json("users/a/following.json", { uids: ["c", "b"], updatedAt: now });
  json("users/b/following.json", { uids: ["a"], updatedAt: now });
  json("users/c/following.json", { uids: ["a"], updatedAt: now });
  json("users/a/followers.json", { uids: ["b", "c"], updatedAt: now });
  json("users/b/followers.json", { uids: ["a"], updatedAt: now });
  json("users/c/followers.json", { uids: ["a"], updatedAt: now });
  const invite = { inviterUid: "a", inviterName: "テスト", gameId: "nana", roomCode: "ABCD", createdAt: now };
  json("users/b/invites.json", {
    invites: [
      { ...invite, inviteId: "one", status: "unread", readAt: null },
      { ...invite, inviteId: "two", status: "read", readAt: now + 1 },
    ],
    updatedAt: now,
  });
  return data;
}

export function mockR2(data: Map<string, Buffer>): RequestApi {
  const prefix = "r2/buckets/bodobako-user-data/objects";
  const etag = (body: Buffer) => createHash("sha256").update(body).digest("hex");
  return async (route, payload) => {
    assert.equal(payload, undefined);
    assert.ok(route.startsWith(prefix));
    if (route.startsWith(prefix + "/")) {
      const key = decodeURIComponent(route.slice(prefix.length + 1));
      const body = data.get(key)!;
      return new Response(new Uint8Array(body), {
        headers: { "ETag": `"${etag(body)}"`, "Content-Type": key.endsWith("/avatar") ? "image/jpeg" : "text/plain" },
      });
    }
    const cursor = new URL(route, "https://example.invalid").searchParams.get("cursor");
    const start = cursor ? parseInt(cursor) : 0;
    const next = start + 5;
    const result = [...data].slice(start, next).map(([key, body]) => ({
      key, etag: etag(body), size: body.length, last_modified: "2026-01-05T00:00:00Z",
    }));
    return Response.json({
      success: true, result,
      result_info: next < data.size ? { is_truncated: true, cursor: `${next}+/=` } : undefined,
    });
  };
}
