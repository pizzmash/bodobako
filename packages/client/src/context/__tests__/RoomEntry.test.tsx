import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { wsClient } from "../../lib/socket";
import { AuthProvider } from "../AuthContext";
import { RoomProvider, useRoom } from "../RoomContext";

let notify: (user: { getIdToken: () => Promise<string> } | null) => Promise<void>;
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
