import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider } from "../../context/AuthContext";
import { Lobby } from "../Lobby";

vi.mock("../../context/RoomContext", () => ({ useRoom: () => ({ playerName: "船長" }) }));
vi.mock("@bodobako/shared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@bodobako/shared")>();
  const fixture = { id: "human-test", name: "登録テスト・人間用", description: "対応表示の確認", minPlayers: 2, maxPlayers: 3 };
  const cpu = { maxSeats: 2, canAct: vi.fn(), chooseMove: vi.fn() };
  return { ...actual, getAllGames: () => [
    ...actual.getAllGames(), fixture, { ...fixture, id: "cpu-test", name: "登録テスト・CPUあり", cpu },
  ] };
});
vi.mock("../../lib/firebase", () => ({ auth: {}, googleProvider: {} }));
vi.mock("firebase/auth", () => ({
  onIdTokenChanged: (_auth: unknown, notify: (user: unknown) => void) => {
    notify({ getIdToken: async () => "test-token" });
    return () => {};
  },
}));

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

it("CPUを登録したゲームだけに対応表示を付ける", async () => {
  const api = vi.fn(async (url: string) => Response.json(url.endsWith("/invites") ? [] : { displayName: "船長" }));
  vi.stubGlobal("fetch", api);
  render(<AuthProvider><Lobby /></AuthProvider>);
  await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining("/invites"), expect.anything()));
  fireEvent.change(screen.getByRole("searchbox", { name: "ゲーム検索" }), { target: { value: "登録テスト" } });
  expect(screen.getByText("登録テスト・人間用")).toBeTruthy();
  const article = screen.getByText("登録テスト・CPUあり").closest("article");
  expect(screen.getByText("CPU対応").closest("article")).toBe(article);
});

it("改名前のお気に入りと招待にヘルパゴスを表示し、更新時に新IDを保存する", async () => {
  const api = vi.fn(async (url: string) => {
    if (url.endsWith("/users/me")) {
      return Response.json({ displayName: "船長", favoriteGames: ["mujinto", "coyote"] });
    }
    if (url.endsWith("/invites")) {
      return Response.json([{ inviteId: "1", inviterName: "海風", roomCode: "ABCD", gameId: "mujinto" }]);
    }
    return Response.json({});
  });
  vi.stubGlobal("fetch", api);
  render(
    <AuthProvider>
      <Lobby />
    </AuthProvider>,
  );

  const invite = await screen.findByRole("dialog", { name: "招待通知" });
  expect(invite.textContent).toContain("海風さんからヘルパゴスへの招待が届きました");
  fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByRole("button", { name: "ヘルパゴスをお気に入りから削除" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "コヨーテをお気に入りから削除" }));
  expect(api).toHaveBeenCalledWith(
    expect.stringContaining("/users/me/favorites"),
    expect.objectContaining({ method: "PUT", body: JSON.stringify({ gameIds: ["hellapagos"] }) }),
  );
  expect(JSON.parse(localStorage.getItem("favoriteGames")!)).toEqual(["hellapagos"]);
});
