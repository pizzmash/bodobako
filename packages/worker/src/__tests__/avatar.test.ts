import { env, SELF } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAvatar, getProfile, putAvatar, upsertProfile } from "../lib/d1UserStorage.js";
import * as firebase from "../lib/verifyFirebaseToken.js";

// 単色のテスト画像。JPEG はクライアントと同じ 128×128。
function bytes(base64: string) {
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}
const jpeg = bytes("/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCACAAIADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAYH/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AngGgpIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/9k=");
const png = bytes("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGMwKDhjUHCGAUIBACVuBbFQnv4mAAAAAElFTkSuQmCC");
const webp = bytes("UklGRjoAAABXRUJQVlA4IC4AAADQAQCdASoCAAIAAUAmJaACdLoB+AADsAD+7Qcv/UGfIM+QZ+ql/8wSvyDcqAAA");
const db = env.USER_DB;
const google = "https://example.org/google.jpg";
let uid: string;

beforeEach(async () => {
  uid = crypto.randomUUID();
  vi.spyOn(firebase, "verifyFirebaseToken").mockImplementation(async token =>
    token === "test" ? { uid, picture: google } : null);
  await upsertProfile(db, uid, "海", google);
});
afterEach(() => { vi.restoreAllMocks(); });

function upload(data: Uint8Array, type: string, token = "test") {
  const body = new FormData();
  body.append("avatar", new Blob([data], { type }), "image");
  return SELF.fetch("https://example.org/users/me/avatar", {
    method: "PUT", headers: { Authorization: "Bearer " + token }, body,
  });
}

describe("D1 のアバター", () => {
  it("登録・差し替えは URL と BLOB が対応し、削除時には Google 画像に戻る", async () => {
    const path = `https://example.org/users/${uid}/avatar`;
    expect((await SELF.fetch(path)).status).toBe(404);
    const urls = new Set<string>();
    for (const [type, data] of [["image/jpeg", jpeg], ["image/png", png], ["image/webp", webp]] as const) {
      const res = await upload(data, type);
      expect(res.status).toBe(200);
      const { photoURL } = await res.json<{ photoURL: string }>();
      expect(photoURL.startsWith(path + "?v=")).toBe(true);
      urls.add(photoURL);
      expect((await upsertProfile(db, uid, "空", google)).photoURL).toBe(photoURL);
      const image = await SELF.fetch(photoURL);
      expect(image.headers.get("Content-Type")).toBe(type);
      expect(image.headers.get("Cache-Control")).toBe("public, max-age=3600");
      expect(new Uint8Array(await image.arrayBuffer())).toEqual(data);
    }
    expect(urls.size).toBe(3);
    for (let i = 0; i < 2; i++) {
      const deleted = await SELF.fetch("https://example.org/users/me/avatar", {
        method: "DELETE", headers: { Authorization: "Bearer test" },
      });
      expect(deleted.status).toBe(200);
      expect((await SELF.fetch(path)).status).toBe(404);
      expect((await getProfile(db, uid))?.photoURL).toBe(google);
    }
  });

  it("64 KiB ちょうどの JPEG は保存し、1バイト超の差し替えは拒否して元画像を維持する", async () => {
    const padded = (size: number) => {
      const data = new Uint8Array(size);
      data.set([0xff, 0xd8, 0xff, 0xfe]); // SOI とコメントセグメント
      new DataView(data.buffer).setUint16(4, size - jpeg.length - 2);
      data.set(jpeg.subarray(2), size - jpeg.length + 2);
      return data;
    };
    const full = padded(65536);
    const response = await upload(full, "image/jpeg");
    expect(response.status).toBe(200);
    const { photoURL } = await response.json<{ photoURL: string }>();
    expect((await upload(padded(65537), "image/jpeg")).status).toBe(400);
    expect((await getProfile(db, uid))?.photoURL).toBe(photoURL);
    const saved = new Uint8Array(await (await SELF.fetch(photoURL)).arrayBuffer());
    expect(saved.length).toBe(full.length);
    expect(saved.every((byte, i) => byte === full[i])).toBe(true);
  });

  it("不正な MIME・破損・上限超過・未認証と未登録の画像は保存しない", async () => {
    expect((await upload(jpeg, "image/png")).status).toBe(400);
    expect((await upload(png, "text/plain")).status).toBe(400);
    expect((await upload(jpeg.slice(0, -1), "image/jpeg")).status).toBe(400);
    expect((await upload(new Uint8Array(65537), "image/jpeg")).status).toBe(400);
    expect((await upload(new Uint8Array(90000), "image/jpeg")).status).toBe(413);
    expect((await upload(jpeg, "image/jpeg", "invalid")).status).toBe(401);
    expect(await getAvatar(db, uid)).toBeNull();
    expect((await getProfile(db, uid))?.photoURL).toBe(google);
    uid = crypto.randomUUID();
    expect((await upload(png, "image/png")).status).toBe(404);
    expect(await getAvatar(db, uid)).toBeNull();
  });

  it("画像行の保存に失敗するとプロフィールの変更もロールバックする", async () => {
    await expect(putAvatar(db, uid, new ArrayBuffer(65537), "image/jpeg", "/failed")).rejects.toThrow();
    expect((await getProfile(db, uid))?.photoURL).toBe(google);
    expect(await getAvatar(db, uid)).toBeNull();
  });

  it("同時アップロードでも URL と実体が別々の操作にならない", async () => {
    const [a, b] = await Promise.all([upload(jpeg, "image/jpeg"), upload(png, "image/png")]);
    const urls = await Promise.all([a, b].map(async res => (await res.json<{ photoURL: string }>()).photoURL));
    const profile = await getProfile(db, uid);
    const avatar = await getAvatar(db, uid);
    expect(urls).toContain(profile?.photoURL);
    expect(avatar?.data).toEqual(profile?.photoURL === urls[0] ? jpeg : png);
  });
});
