import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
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
import { RoomPage } from "../RoomPage";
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

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("未ログインの待機室はデフォルトアイコンを使い、ホストにも招待ボタンを表示しない", () => {
    mockUseRoom.mockReturnValue(baseRoomState());
    mockUseAuth.mockReturnValue({ idToken: null });

    render(<Room />);

    expect(screen.queryByRole("button", { name: "フレンドを招待" })).toBeNull();
    expect(screen.queryByRole("group", { name: "CPUの人数" })).toBeNull();
    const rows = within(screen.getByRole("list", { name: "参加者一覧" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expectDefaultAvatars(rows);
  });

  it("CPUの上限が届いたら、ゲストのホストも確定した人数から増減できる", () => {
    const state = baseRoomState();
    const setCpuCount = vi.fn();
    const room = { ...state.room, maxCpuSeats: 1, players: state.room.players.slice(0, 1) };
    mockUseAuth.mockReturnValue({ idToken: null });
    mockUseRoom.mockReturnValue({ ...state, room, setCpuCount });
    const { rerender } = render(<Room />);
    const add = screen.getByRole<HTMLButtonElement>("button", { name: "CPUを追加" });
    const remove = screen.getByRole<HTMLButtonElement>("button", { name: "CPUを外す" });
    const start = screen.getByRole<HTMLButtonElement>("button", { name: "ゲーム開始" });
    expect(remove.disabled).toBe(true);
    fireEvent.click(add);
    expect(setCpuCount).toHaveBeenCalledWith(1);
    expect(start.disabled).toBe(true);
    const players = [...room.players, { id: "bot", name: "CPU 1", kind: "cpu" }];
    mockUseRoom.mockReturnValue({ ...state, room: { ...room, players }, setCpuCount });
    rerender(<Room />);
    expect(add.disabled).toBe(true);
    expect(start.disabled).toBe(false);
    fireEvent.click(remove);
    expect(setCpuCount).toHaveBeenLastCalledWith(0);

    mockUseRoom.mockReturnValue({ ...state, room: { ...room, players, hostId: "other" }, setCpuCount });
    rerender(<Room />);
    expect(screen.queryByRole("group", { name: "CPUの人数" })).toBeNull();
    expect(screen.getByRole("img", { name: "CPU" })).toBeTruthy();
    expect(screen.getByText("CPU 1")).toBeTruthy();
  });

  it("参加とCPU追加が競合した時は満員を表示し、エラーを人数変更のそばに出す", () => {
    const state = baseRoomState();
    mockUseAuth.mockReturnValue({ idToken: null });
    mockUseRoom.mockReturnValue({
      ...state, room: { ...state.room, maxCpuSeats: 0 }, errorMsg: "ルームの定員を超えています",
    });
    render(<Room />);
    const controls = within(screen.getByRole("group", { name: "CPUの人数" }));
    expect(controls.getByText("満員")).toBeTruthy();
    expect(controls.getByRole<HTMLButtonElement>("button", { name: "CPUを追加" }).disabled).toBe(true);
    expect(controls.getByRole("alert").textContent).toBe("ルームの定員を超えています");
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

  it("後から参加したゲストには、他の人の取得を待たずにホストの写真・色・背景を表示する", async () => {
    const { room } = baseRoomState(true);
    room.players.push({ id: "p3", name: "空", userId: undefined });
    mockUseRoom.mockReturnValue({ room, playerId: "p3" });
    mockUseAuth.mockReturnValue({ idToken: null });
    let resolveHost!: (result: Response) => void;
    const loadingHost = new Promise<Response>(resolve => { resolveHost = resolve; });
    const api = vi.fn((url: string) => url.endsWith("/users/uid-1/profile")
      ? loadingHost
      : new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", api);
    const { rerender } = render(<Room />);

    // room:join の応答直後、同じ参加者一覧が room:updated でも届く。
    mockUseRoom.mockReturnValue({ room: structuredClone(room), playerId: "p3" });
    rerender(<Room />);
    await act(async () => resolveHost(Response.json({
      uid: "uid-1", displayName: "Alice", photoURL: "/host.webp",
      cardStyle: { accentColor: "#10b981", bgPattern: "dots" },
    })));

    const [host, other, guest] = screen.getAllByRole("listitem");
    expect(within(host).getByRole("img", { name: "Alice" }).getAttribute("src")).toBe("/host.webp");
    const style = (host.firstElementChild as HTMLElement).style;
    expect(style.getPropertyValue("--bb-seat-color")).toBe("#10b981");
    expect(style.backgroundImage).toContain("radial-gradient");
    expectDefaultAvatars([other, guest]);
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("参加者側ではゲーム開始後もホストの写真とバナーを引き継ぎ、参加者情報にも表示する", async () => {
    const { room } = baseRoomState(true);
    room.players[1].userId = undefined;
    const state = { room, playerId: "p2", playerName: "Bob", gameState: null, gameResult: null };
    mockUseRoom.mockReturnValue(state);
    mockUseAuth.mockReturnValue({ idToken: null });
    const api = vi.fn()
      .mockResolvedValueOnce(Response.json({
        uid: "uid-1", displayName: "Alice", photoURL: "/host.webp",
        cardStyle: { accentColor: "#10b981", bgPattern: "dots" },
      }))
      .mockResolvedValue(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", api);
    const router = createMemoryRouter([{ path: "/room/:code", element: <RoomPage /> }], {
      initialEntries: ["/room/ABCD"],
    });
    render(<RouterProvider router={router} />);
    await screen.findByRole("img", { name: "Alice" });

    mockUseRoom.mockReturnValue({ ...state, room: { ...structuredClone(room), status: "playing" } });
    await act(() => router.navigate("/room/ABCD", { replace: true }));
    const button = await screen.findByRole("button", { name: "Alice の情報を表示" });
    expect(within(button).getByRole("img").getAttribute("src")).toBe("/host.webp");
    const card = button.closest<HTMLElement>(".bb-seat")!;
    expect(card.style.getPropertyValue("--bb-seat-color")).toBe("#10b981");
    expect(card.style.backgroundImage).toContain("radial-gradient");
    fireEvent.click(button);
    const info = screen.getByRole("dialog", { name: "参加者情報" });
    expect(within(info).getByRole("img", { name: "Alice" }).getAttribute("src")).toBe("/host.webp");
    expect(api).toHaveBeenCalledOnce();
  });

  it("一時的に失敗した人だけ再取得し、未登録の人には共通アイコンを残す", async () => {
    vi.useFakeTimers();
    mockUseRoom.mockReturnValue({ ...baseRoomState(true), playerId: "p2" });
    mockUseAuth.mockReturnValue({ idToken: null });
    const api = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ photoURL: "/host.webp" }));
    vi.stubGlobal("fetch", api);
    render(<Room />);
    await act(async () => { await vi.runAllTimersAsync(); });
    const [host, guest] = screen.getAllByRole("listitem");
    expect(within(host).getByRole("img", { name: "Alice" }).getAttribute("src")).toBe("/host.webp");
    expectDefaultAvatars([guest]);
    expect(api).toHaveBeenCalledTimes(3);
    expect(api.mock.calls[2][0]).toContain("/users/uid-1/profile");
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
