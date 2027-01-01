import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { wsClient } from "../../lib/socket";
import { AuthProvider, useAuth } from "../AuthContext";
import { RoomProvider, useRoom } from "../RoomContext";

let notify: (user: { uid?: string; getIdToken: () => Promise<string> } | null) => Promise<void>;
vi.mock("../../lib/firebase", () => ({ auth: {}, googleProvider: {} }));
vi.mock("firebase/auth", () => ({
  onIdTokenChanged: (_auth: unknown, callback: typeof notify) => {
    notify = callback;
    return () => {};
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  return <MemoryRouter><AuthProvider><RoomProvider>{children}</RoomProvider></AuthProvider></MemoryRouter>;
}

beforeEach(() => {
  localStorage.setItem("bodobako:playerName", "以前の名前");
  vi.spyOn(wsClient, "createRoom").mockResolvedValue({ code: "ABCD", playerId: "p1" });
  vi.spyOn(wsClient, "connect").mockImplementation(() => {});
  vi.spyOn(wsClient, "connected", "get").mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("保存名があっても、最新のログイン情報とプロフィールの復元後に一度だけ作成する", async () => {
  let complete!: (profile: Response) => void;
  const pending = new Promise<Response>(resolve => { complete = resolve; });
  vi.stubGlobal("fetch", vi.fn()
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(Response.json({ displayName: "海" })));
  const { result } = renderHook(useRoom, { wrapper });
  act(() => result.current.createRoom(result.current.playerName, "aiuebattle"));
  expect(result.current.isCreatingRoom).toBe(true);
  expect(wsClient.createRoom).not.toHaveBeenCalled();

  let first!: Promise<void>;
  await act(async () => { first = notify({ getIdToken: async () => "first" }); });
  expect(wsClient.createRoom).not.toHaveBeenCalled();
  await act(() => notify({ getIdToken: async () => "current" }));
  await act(async () => {
    complete(Response.json({ displayName: "古い応答" }));
    await first;
  });
  expect(result.current.playerName).toBe("海");
  expect(wsClient.createRoom).toHaveBeenCalledOnce();
  expect(wsClient.createRoom).toHaveBeenCalledWith(expect.objectContaining({
    playerName: "海", gameId: "aiuebattle", idToken: "current",
  }));
});

it("サインイン中も席の復帰を試し、新規参加になったときだけ本人の情報を待つ", async () => {
  localStorage.setItem("bodobako:sessionToken", crypto.randomUUID());
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ displayName: "空" })));
  const request = vi.spyOn(wsClient, "request")
    .mockRejectedValueOnce(new Error("セッションが見つかりません"))
    .mockResolvedValueOnce({ room: { code: "ABCD" }, playerId: "p2" });
  const { result } = renderHook(useRoom, { wrapper });
  await act(() => notify(null));
  let complete!: (value: string) => void;
  const pending = new Promise<string>(resolve => { complete = resolve; });
  act(() => { void notify({ getIdToken: () => pending }); });

  await act(async () => result.current.connectToRoom("ABCD", result.current.playerName));
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith(expect.objectContaining({ type: "session:reconnect" }));
  await act(async () => complete("current"));
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenLastCalledWith(expect.objectContaining({
    type: "room:join", roomCode: "ABCD", playerName: "空", idToken: "current",
  }));
});

it("トークンを取得できなければゲストの席を作らず、作成中の表示を解除する", async () => {
  const { result } = renderHook(useRoom, { wrapper });
  act(() => result.current.createRoom(result.current.playerName, "aiuebattle"));
  await act(() => notify({ getIdToken: async () => { throw new Error("offline"); } }));
  expect(wsClient.createRoom).not.toHaveBeenCalled();
  expect(result.current.isCreatingRoom).toBe(false);
  expect(result.current.errorMsg).toContain("ログイン");
});

it("プロフィールが503でも新規登録せず、本人のトークンと入力した名前で作成する", async () => {
  const request = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", request);
  const { result } = renderHook(useRoom, { wrapper });
  act(() => result.current.createRoom("海", "nana"));
  await act(() => notify({ getIdToken: async () => "current" }));
  expect(request).toHaveBeenCalledOnce();
  expect(wsClient.createRoom).toHaveBeenCalledWith(expect.objectContaining({
    playerName: "海", gameId: "nana", idToken: "current",
  }));
});

it("プロフィール取得がタイムアウトしても入室待ちを解除する", async () => {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
  vi.stubGlobal("fetch", vi.fn((_url, { signal }: RequestInit) => new Promise((_, reject) => {
    signal?.addEventListener("abort", () => reject(new Error("timeout")));
  })));
  const { result } = renderHook(useRoom, { wrapper });
  act(() => result.current.createRoom("海", "nana"));
  let pending!: Promise<void>;
  await act(async () => { pending = notify({ getIdToken: async () => "current" }); });
  expect(timeout).toHaveBeenCalledWith(5000);
  await act(async () => {
    controller.abort();
    await pending;
  });
  expect(wsClient.createRoom).toHaveBeenCalledWith(expect.objectContaining({ idToken: "current" }));
});

it("本人のアバターのキャッシュキーをプロフィール取得の度に変えない", async () => {
  const photoURL = "https://example.org/users/me/avatar?v=123";
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ displayName: "海", photoURL })));
  const { result } = renderHook(useAuth, { wrapper });
  for (const token of ["first", "current"]) {
    await act(() => notify({ getIdToken: async () => token }));
    expect(result.current.profilePhotoURL).toBe(photoURL);
  }
});

it("アカウント切り替え時に D1 が停止しても前の人のプロフィールとお気に入りを引き継がない", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({
      displayName: "海", friendCode: "ABCDEFGH", photoURL: "/users/a/avatar",
      cardStyle: { bgPattern: "dots" }, favoriteGames: ["nana"],
    }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ displayName: "空", favoriteGames: ["blokus"] }))
    .mockResolvedValueOnce(Response.json({ favoriteGames: ["blokus", "coyote"] }));
  vi.stubGlobal("fetch", request);
  const { result } = renderHook(useAuth, { wrapper });
  await act(() => notify({ uid: "a", getIdToken: async () => "a" }));
  expect(result.current.favoriteGames).toEqual(["nana"]);
  await act(() => notify({ uid: "b", getIdToken: async () => "b" }));
  expect(result.current).toMatchObject({
    idToken: "b", appDisplayName: null, friendCode: null, profilePhotoURL: null, cardStyle: null, favoriteGames: [],
  });
  expect(localStorage.getItem("favoriteGames")).toBeNull();
  // 復旧したら先に本人の保存値を再取得してから書く。空のリストで上書きしない。
  await act(() => result.current.toggleFavorite("coyote"));
  expect(request).toHaveBeenCalledTimes(4);
  expect(request).toHaveBeenLastCalledWith(expect.stringContaining("/users/me/favorites"),
    expect.objectContaining({ body: JSON.stringify({ gameIds: ["blokus", "coyote"] }) }));
});

it("初回のプロフィールが取れない間は端末の古いお気に入りを D1 に送らない", async () => {
  localStorage.setItem("favoriteGames", '["nana"]');
  const request = vi.fn(async () => new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", request);
  const { result } = renderHook(useAuth, { wrapper });
  await act(() => notify({ uid: "b", getIdToken: async () => "b" }));
  await act(() => result.current.toggleFavorite("coyote"));
  expect(request).not.toHaveBeenCalledWith(expect.stringContaining("/users/me/favorites"), expect.anything());
  expect(result.current.idToken).toBe("b");
});

it("同じ本人の再認証では設定を維持し、別の人に切り替えた後の遅い保存応答は無視する", async () => {
  let complete!: (profile: Response) => void;
  const pending = new Promise<Response>(resolve => { complete = resolve; });
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ displayName: "海", favoriteGames: ["nana"] }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(Response.json({ displayName: "空", favoriteGames: ["coyote"] })));
  const { result } = renderHook(useAuth, { wrapper });
  await act(() => notify({ uid: "a", getIdToken: async () => "a" }));
  await act(() => notify({ uid: "a", getIdToken: async () => "refresh" }));
  expect(result.current).toMatchObject({ appDisplayName: "海", favoriteGames: ["nana"], idToken: "refresh" });
  const change = result.current.updateDisplayName("波");
  await act(() => notify({ uid: "b", getIdToken: async () => "b" }));
  await act(async () => {
    complete(Response.json({ displayName: "波", favoriteGames: ["nana"] }));
    await change;
  });
  expect(result.current).toMatchObject({ appDisplayName: "空", favoriteGames: ["coyote"], idToken: "b" });
});
