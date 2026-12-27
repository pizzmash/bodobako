import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockUseRoom = vi.fn();
const mockUseAuth = vi.fn();

vi.mock("../../context/RoomContext", () => ({
  useRoom: () => mockUseRoom(),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

import { RematchConfirmModal } from "../RematchConfirmModal";
import { Room } from "../Room";
import { Avatar } from "../ui/Avatar";

function baseRoomState(withProfiles = false) {
  return {
    room: {
      code: "ABCD",
      gameId: "aiuebattle",
      players: [
        { id: "p1", name: "Alice", userId: withProfiles ? "uid-1" : undefined },
        { id: "p2", name: "Bob", userId: withProfiles ? "uid-2" : undefined },
      ],
      hostId: "p1",
      status: "waiting" as const,
      gameState: null,
    },
    playerId: "p1",
    startGame: vi.fn(),
    leaveRoom: vi.fn(),
    isCreatingRoom: false,
    creatingGameId: null,
  };
}

function expectDefaultAvatars(rows: HTMLElement[]) {
  const standard = render(<Avatar variant="account" displayName="ゲスト" />).container.firstElementChild;
  for (const row of rows) {
    expect(row.querySelector("img")).toBeNull();
    expect(row.querySelector("svg")?.parentElement?.isEqualNode(standard)).toBe(true);
  }
}

describe("待機室・招待・再戦", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it("未ログインの待機室はデフォルトアイコンを使い、ホストにも招待ボタンを表示しない", () => {
    mockUseRoom.mockReturnValue(baseRoomState());
    mockUseAuth.mockReturnValue({ idToken: null });

    render(<Room />);

    expect(screen.queryByRole("button", { name: "フレンドを招待" })).toBeNull();
    const rows = within(screen.getByRole("list", { name: "参加者一覧" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expectDefaultAvatars(rows);
  });

  it("ホストでログイン済みなら招待ボタンは有効", () => {
    mockUseRoom.mockReturnValue(baseRoomState());
    mockUseAuth.mockReturnValue({ idToken: "token" });

    render(<Room />);

    const inviteButton = screen.getByRole("button", { name: "フレンドを招待" });
    expect(inviteButton).toBeTruthy();
    expect((inviteButton as HTMLButtonElement).disabled).toBe(false);
  });

  it("ホスト以外には招待ボタンを表示しない", () => {
    const state = baseRoomState();
    mockUseRoom.mockReturnValue({ ...state, playerId: "p2" });
    mockUseAuth.mockReturnValue({ idToken: "token" });

    render(<Room />);

    expect(screen.queryByRole("button", { name: "フレンドを招待" })).toBeNull();
  });

  it("相互フレンドを検索して選び、招待に失敗しても同じ相手に再試行できる", async () => {
    mockUseRoom.mockReturnValue(baseRoomState());
    mockUseAuth.mockReturnValue({ idToken: "token" });

    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/followers")) {
        return Response.json([
          { uid: "u1", displayName: "うみ", isFollowing: true },
          { uid: "u2", displayName: "そら", isFollowing: false },
          { uid: "u3", displayName: "やま", isFollowing: true },
        ]);
      }
      return Response.json(url.endsWith("/invites") ? { created: 1 } : {});
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Room />);

    fireEvent.click(screen.getByRole("button", { name: "フレンドを招待" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/users/me/followers"),
        expect.objectContaining({
          headers: { Authorization: "Bearer token" },
        }),
      );
    });

    await screen.findByRole("checkbox", { name: "うみ" });
    expect(screen.queryByText("そら")).toBeNull();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    fireEvent.change(screen.getByRole("searchbox", { name: "フレンド名で検索" }), {
      target: { value: "やま" },
    });
    fireEvent.click(screen.getByRole("button", { name: "表示中を全選択" }));
    const send = screen.getByRole<HTMLButtonElement>("button", { name: "招待を送信" });
    fetchMock.mockResolvedValueOnce(Response.json({ error: "送信できませんでした" }, { status: 503 }));
    fireEvent.click(send);
    expect((await screen.findByRole("alert")).textContent).toBe("送信できませんでした");
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "やま" }).checked).toBe(true);
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await screen.findByText("1人に招待を送りました");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/rooms/ABCD/invites"),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ invitedUids: ["u3"] }) }),
    );
    expect(send.disabled).toBe(true);
  });

  it("待機室は自分と相手の写真、名前、ホストの印を席ごとに表示する", async () => {
    const state = baseRoomState(true);
    mockUseRoom.mockReturnValue(state);
    mockUseAuth.mockReturnValue({ profilePhotoURL: "/my-photo.webp", cardStyle: { accentColor: "#14b8a6" } });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json({
      photoURL: url.includes("uid-2") ? "/their-photo.webp" : "/previous-photo.webp",
    })));
    render(<Room />);
    await screen.findByRole("img", { name: "Bob" });
    expect(screen.getByRole("img", { name: "Alice" }).getAttribute("src")).toBe("/my-photo.webp");
    expect(screen.getByRole("img", { name: "Bob" }).getAttribute("src")).toBe("/their-photo.webp");
    const [host, guest] = screen.getAllByRole("listitem");
    expect(host.textContent).toContain("あなた");
    expect(host.textContent).toContain("ホスト");
    expect(guest.textContent).not.toContain("ホスト");
  });

  it("再戦希望順に本人の登録画像を表示し、未登録・ゲスト・読込失敗時は共通の人物アイコンを使う", async () => {
    const { room } = baseRoomState(true);
    mockUseAuth.mockReturnValue({ profilePhotoURL: "/my-photo.webp" });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json({
      photoURL: url.includes("uid-2") ? "/bob.webp" : "",
    })));
    render(
      <RematchConfirmModal
        rematchRequests={["p2", "p4", "p1", "p3"]}
        allPlayers={[...room.players, { id: "p3", name: "ゲスト" }, { id: "p4", name: "空", userId: "uid-4" }]}
        playerId="p1"
        minPlayers={2}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const list = screen.getByRole("list", { name: "再戦希望者" });
    const [bobRow, emptyRow, myRow, guestRow] = within(list).getAllByRole("listitem");
    const bob = await within(bobRow).findByRole("img", { name: "Bob" });
    expect(bob.getAttribute("src")).toBe("/bob.webp");
    expect(within(myRow).getByRole("img", { name: "Alice" }).getAttribute("src")).toBe("/my-photo.webp");
    fireEvent.error(bob);
    expectDefaultAvatars([emptyRow, guestRow, bobRow]);
  });
});
