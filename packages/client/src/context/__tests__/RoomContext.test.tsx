import { act, render, waitFor } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

// -------------------------------------------------------------------------
// wsClient モック
// -------------------------------------------------------------------------

const mockWsClient = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  send: vi.fn(),
  request: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  once: vi.fn(),
  createRoom: vi.fn(),
  connectionId: 1,
  get connected() { return true; },
};

// ハンドラを保存するMap（on/offで登録されたハンドラを追跡）
const eventHandlers = new Map<string, Set<(data: unknown) => void>>();

beforeEach(() => {
  vi.clearAllMocks();
  mockWsClient.connectionId = 1;
  eventHandlers.clear();

  // on: ハンドラを保存
  (mockWsClient.on as Mock).mockImplementation((type: string, handler: (d: unknown) => void) => {
    if (!eventHandlers.has(type)) eventHandlers.set(type, new Set());
    eventHandlers.get(type)!.add(handler);
  });

  // off: ハンドラを削除
  (mockWsClient.off as Mock).mockImplementation((type: string, handler: (d: unknown) => void) => {
    eventHandlers.get(type)?.delete(handler);
  });

  // localStorage をリセット
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// モジュールをモック
vi.mock("../../lib/socket", () => ({
  wsClient: mockWsClient,
  API_BASE: "http://localhost:8787",
}));

// AuthContext をモック（Firebase 初期化を回避）
vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ idToken: null }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// -------------------------------------------------------------------------
// サーバーイベントシミュレーター
// -------------------------------------------------------------------------

function simulateServerEvent(type: string, data: unknown) {
  const handlers = eventHandlers.get(type);
  if (handlers) {
    for (const handler of handlers) {
      handler(data);
    }
  }
}

// -------------------------------------------------------------------------
// テスト用ヘルパー
// -------------------------------------------------------------------------

// モジュールを直接インポートしてテスト
async function renderRoomProvider() {
  const { RoomProvider, useRoom } = await import("../../context/RoomContext.js");

  let contextValue: ReturnType<typeof useRoom> | null = null;

  function ContextCapture() {
    contextValue = useRoom();
    return null;
  }

  const result = render(
    <MemoryRouter initialEntries={["/"]}>
      <RoomProvider>
        <ContextCapture />
      </RoomProvider>
    </MemoryRouter>
  );

  return { result, getContext: () => contextValue! };
}

// -------------------------------------------------------------------------
// テスト本体
// -------------------------------------------------------------------------

describe("setPlayerName", () => {
  it("playerNameが更新されてlocalStorageに保存される", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().setPlayerName("Alice");
    });

    expect(getContext().playerName).toBe("Alice");
    expect(localStorage.getItem("bodobako:playerName")).toBe("Alice");
  });
});

describe("createRoom", () => {
  it("wsClient.createRoomを呼び出す", async () => {
    (mockWsClient.createRoom as Mock).mockResolvedValue({ code: "ABCD", playerId: "p1" });

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().createRoom("Alice", "aiuebattle");
    });

    await waitFor(() => {
      expect(mockWsClient.createRoom).toHaveBeenCalledWith(
        expect.objectContaining({ playerName: "Alice", gameId: "aiuebattle" })
      );
    });
  });

  it("createRoom成功後にwsClient.connectが呼ばれる", async () => {
    (mockWsClient.createRoom as Mock).mockResolvedValue({ code: "ABCD", playerId: "p1" });

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().createRoom("Alice", "aiuebattle");
    });

    await waitFor(() => {
      expect(mockWsClient.connect).toHaveBeenCalledWith("ABCD", expect.any(String));
    });
  });

  it("createRoom失敗時にerrorMsgが設定される", async () => {
    (mockWsClient.createRoom as Mock).mockRejectedValue(new Error("サーバーエラー"));

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().createRoom("Alice", "aiuebattle");
    });

    await waitFor(() => {
      expect(getContext().errorMsg).toBe("サーバーエラー");
    });
  });

  it("createRoom中はisCreatingRoom=trueになる", async () => {
    // Promiseが解決しないままにする
    let resolveCreate: ((v: unknown) => void) | null = null;
    (mockWsClient.createRoom as Mock).mockReturnValue(
      new Promise((resolve) => { resolveCreate = resolve; })
    );

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().createRoom("Alice", "aiuebattle");
    });

    expect(getContext().isCreatingRoom).toBe(true);

    // resolveして後片付け
    await act(async () => {
      resolveCreate?.({ code: "ABCD", playerId: "p1" });
    });
  });
});

describe("leaveRoom", () => {
  it("wsClient.sendとwsClient.disconnectを呼び出す", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().leaveRoom();
    });

    expect(mockWsClient.send).toHaveBeenCalledWith({ type: "room:leave" });
    expect(mockWsClient.disconnect).toHaveBeenCalled();
  });

  it("leaveRoom後にroomがnullになる", async () => {
    const { getContext } = await renderRoomProvider();

    // roomを設定
    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: { code: "ABCD", gameId: "aiuebattle", players: [], hostId: "p1", status: "waiting", gameState: null },
      });
    });

    act(() => {
      getContext().leaveRoom();
    });

    expect(getContext().room).toBeNull();
  });
});

describe("proceedLeave", () => {
  it("navigateせずにWS切断と状態クリアをする", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().proceedLeave();
    });

    expect(mockWsClient.send).toHaveBeenCalledWith({ type: "room:leave" });
    expect(mockWsClient.disconnect).toHaveBeenCalled();
    expect(getContext().room).toBeNull();
  });
});

describe("サーバーイベント - room:updated", () => {
  it("room:updatedではルームだけを更新し、本人の席をホストと決めつけない", async () => {
    const { getContext } = await renderRoomProvider();

    const roomData = {
      code: "ABCD",
      gameId: "aiuebattle",
      players: [{ id: "p1", name: "Alice" }],
      hostId: "p1",
      status: "waiting" as const,
      gameState: null,
    };

    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: roomData,
      });
    });

    expect(getContext().room).toEqual(roomData);
    expect(getContext().playerId).toBeNull();
    expect(localStorage.getItem("bodobako:playerId")).toBeNull();
  });

  it("room:updatedイベントでisCreatingRoomがfalseになる", async () => {
    let resolveCreate: ((v: unknown) => void) | null = null;
    (mockWsClient.createRoom as Mock).mockReturnValue(
      new Promise((resolve) => { resolveCreate = resolve; })
    );

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().createRoom("Alice", "aiuebattle");
    });
    expect(getContext().isCreatingRoom).toBe(true);

    await act(async () => {
      resolveCreate?.({ code: "ABCD", playerId: "p1" });
    });

    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: { code: "ABCD", gameId: "aiuebattle", players: [], hostId: "p1", status: "waiting", gameState: null },
      });
    });

    expect(getContext().isCreatingRoom).toBe(false);
  });
});

describe("サーバーイベント - game:started / game:stateUpdated / game:ended", () => {
  it("game:startedでgameStateが設定される", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: { code: "ABCD", gameId: "aiuebattle", players: [], hostId: "p1", status: "waiting", gameState: null },
      });
    });

    const mockState = { board: [], currentPlayerIndex: 0 };
    act(() => {
      simulateServerEvent("game:started", { type: "game:started", state: mockState });
    });

    expect(getContext().gameState).toEqual({ gameId: "aiuebattle", state: mockState });
    expect(getContext().gameResult).toBeNull();
  });

  it("game:stateUpdatedでgameStateが更新される", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: { code: "ABCD", gameId: "aiuebattle", players: [], hostId: "p1", status: "waiting", gameState: null },
      });
    });

    const newState = { board: [["black"]], currentPlayerIndex: 1 };
    act(() => {
      simulateServerEvent("game:stateUpdated", { type: "game:stateUpdated", state: newState });
    });

    expect(getContext().gameState).toEqual({ gameId: "aiuebattle", state: newState });
  });

  it("game:endedでgameResultが設定される", async () => {
    const { getContext } = await renderRoomProvider();

    const result = { ranking: ["p1", "p2"], scores: {} };
    act(() => {
      simulateServerEvent("game:ended", { type: "game:ended", result });
    });

    expect(getContext().gameResult).toEqual(result);
  });
});

describe("サーバーイベント - room:left", () => {
  it("自動復帰が失効したらロビーで理由を伝える", async () => {
    const { getContext } = await renderRoomProvider();
    const reason = "ルームへの復帰期限を過ぎました";
    act(() => simulateServerEvent("room:left", { type: "room:left", reason }));
    expect(getContext().room).toBeNull();
    expect(getContext().errorMsg).toBe(reason);
  });

  it("room:leftでroomがnullになる", async () => {
    const { getContext } = await renderRoomProvider();

    // まずroomを設定
    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: { code: "ABCD", gameId: "aiuebattle", players: [], hostId: "p1", status: "waiting", gameState: null },
      });
    });

    act(() => {
      simulateServerEvent("room:left", { type: "room:left" });
    });

    expect(getContext().room).toBeNull();
    expect(getContext().gameState).toBeNull();
    expect(getContext().gameResult).toBeNull();
  });
});

describe("サーバーイベント - error", () => {
  it("errorイベントでerrorMsgが設定される", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      simulateServerEvent("error", { type: "error", message: "ルームが満員です" });
    });

    expect(getContext().errorMsg).toBe("ルームが満員です");
  });
});

describe("clearError", () => {
  it("clearErrorでerrorMsgがnullになる", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      simulateServerEvent("error", { type: "error", message: "エラー" });
    });
    expect(getContext().errorMsg).toBe("エラー");

    act(() => {
      getContext().clearError();
    });
    expect(getContext().errorMsg).toBeNull();
  });
});

describe("CPU対戦の同期", () => {
  it("席の希望総数を送り、Workerの確定前には席を増やさない", async () => {
    const { getContext } = await renderRoomProvider();
    const room = {
      code: "ABCD", gameId: "nana", hostId: "me", status: "waiting", gameState: null,
      players: [{ id: "me", name: "自分" }], maxCpuSeats: 1,
    };
    act(() => simulateServerEvent("room:updated", { room }));
    act(() => getContext().setCpuCount(1));
    expect(mockWsClient.send).toHaveBeenCalledWith({ type: "room:set-cpu-count", count: 1 });
    expect(getContext().room?.players).toEqual(room.players);
  });

  it("同時に届いた人間とCPUの手を差分ログが更新順に参照できる", async () => {
    const { getContext } = await renderRoomProvider();
    const room = {
      code: "ABCD", gameId: "nana", hostId: "me", status: "playing", gameState: null,
      players: [{ id: "me", name: "自分" }, { id: "bot", name: "CPU 1", kind: "cpu" }],
    };
    const observed: unknown[] = [];
    act(() => {
      simulateServerEvent("room:updated", { room });
      for (const revision of [0, 1, 2]) {
        const type = revision === 0 ? "game:started" : "game:stateUpdated";
        simulateServerEvent(type, { type, state: { revision }, sync: { gameInstanceId: "one", revision } });
        observed.push(getContext().gameState?.state);
      }
    });
    expect(observed).toEqual([{ revision: 0 }, { revision: 1 }, { revision: 2 }]);
  });
});

describe("startGame / sendMove", () => {
  it("startGameでgame:startメッセージを送信する", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().startGame();
    });

    expect(mockWsClient.send).toHaveBeenCalledWith({ type: "game:start" });
  });

  it("sendMoveでgame:moveメッセージを送信する", async () => {
    const { getContext } = await renderRoomProvider();
    const move = { row: 2, col: 3 };

    act(() => {
      getContext().sendMove(move);
    });

    expect(mockWsClient.send).toHaveBeenCalledWith({ type: "game:move", move });
  });
});

describe("localStorageからのplayerName初期化", () => {
  it("localStorageにplayerNameがあれば初期値として使用される", async () => {
    localStorage.setItem("bodobako:playerName", "Bob");

    const { getContext } = await renderRoomProvider();

    expect(getContext().playerName).toBe("Bob");
  });
});

describe("joinRoom", () => {
  const roomData = {
    code: "ABCD",
    gameId: "aiuebattle",
    players: [
      { id: "p1", name: "Alice" },
      { id: "p2", name: "Bob" },
    ],
    hostId: "p1",
    status: "waiting" as const,
    gameState: null,
  };

  it("成功時にroom・playerIdが設定される", async () => {
    (mockWsClient.request as Mock).mockResolvedValue({
      room: roomData,
      playerId: "p2",
    });

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().joinRoom("ABCD", "Bob");
    });

    await waitFor(() => {
      expect(getContext().room).toEqual(roomData);
      expect(getContext().playerId).toBe("p2");
    });

    expect(mockWsClient.connect).toHaveBeenCalledWith("ABCD", expect.any(String));
    expect(mockWsClient.request).toHaveBeenCalledWith(
      expect.objectContaining({ type: "room:join", roomCode: "ABCD", playerName: "Bob" })
    );
  });

  it("失敗時にerrorMsgが設定されdisconnectが呼ばれる", async () => {
    (mockWsClient.request as Mock).mockRejectedValue(new Error("ルームが満員です"));

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().joinRoom("ABCD", "Bob");
    });

    await waitFor(() => {
      expect(getContext().errorMsg).toBe("ルームが満員です");
    });

    expect(mockWsClient.disconnect).toHaveBeenCalled();
  });
});

describe("connectToRoom", () => {
  const roomData = {
    code: "ABCD",
    gameId: "aiuebattle",
    players: [{ id: "p1", name: "Alice" }],
    hostId: "p1",
    status: "waiting" as const,
    gameState: null,
  };

  it("sessionTokenがある場合はsession:reconnectを試みる", async () => {
    localStorage.setItem("bodobako:sessionToken", "tok-123");
    (mockWsClient.request as Mock).mockResolvedValue({
      room: roomData,
      playerId: "p1",
      gameState: null,
      gameResult: null,
    });

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().connectToRoom("ABCD", "Alice");
    });

    await waitFor(() => {
      expect(getContext().room).toEqual(roomData);
      expect(getContext().playerId).toBe("p1");
    });

    expect(mockWsClient.request).toHaveBeenCalledWith(
      expect.objectContaining({ type: "session:reconnect", sessionToken: "tok-123" })
    );
  });

  it("session:reconnect失敗時はjoinRoomにフォールバックする", async () => {
    localStorage.setItem("bodobako:sessionToken", "tok-123");
    const joinRoomData = {
      ...roomData,
      players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    };
    (mockWsClient.request as Mock)
      .mockRejectedValueOnce(new Error("セッションが見つかりません"))
      .mockResolvedValueOnce({ room: joinRoomData, playerId: "p2" });

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().connectToRoom("ABCD", "Bob");
    });

    await waitFor(() => {
      expect(getContext().room).toEqual(joinRoomData);
    });

    expect(mockWsClient.request).toHaveBeenCalledWith(
      expect.objectContaining({ type: "session:reconnect" })
    );
    expect(mockWsClient.request).toHaveBeenCalledWith(
      expect.objectContaining({ type: "room:join", roomCode: "ABCD" })
    );
  });

  it("sessionTokenがない場合はjoinRoomを直接呼ぶ", async () => {
    // beforeEach で localStorage.clear() 済み → sessionToken なし
    (mockWsClient.request as Mock).mockResolvedValue({
      room: roomData,
      playerId: "p1",
    });

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().connectToRoom("ABCD", "Alice");
    });

    await waitFor(() => {
      expect(mockWsClient.request).toHaveBeenCalledWith(
        expect.objectContaining({ type: "room:join" })
      );
    });

    expect(mockWsClient.request).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "session:reconnect" })
    );
  });
});

describe("bfcache (pageshow) 復元", () => {
  // happy-dom では PageTransitionEvent の persisted オプションが未サポートのため
  // Object.assign でプロパティを付与したイベントを使用する
  function makePageShowEvent(persisted: boolean): Event {
    return Object.assign(new Event("pageshow"), { persisted });
  }

  it("pageshow(persisted=true)かつroom=nullのときwsClient.disconnectが呼ばれる", async () => {
    await renderRoomProvider();

    act(() => {
      window.dispatchEvent(makePageShowEvent(true));
    });

    expect(mockWsClient.disconnect).toHaveBeenCalled();
  });

  it("pageshow(persisted=false)のときwsClient.disconnectは呼ばれない", async () => {
    await renderRoomProvider();

    act(() => {
      window.dispatchEvent(makePageShowEvent(false));
    });

    expect(mockWsClient.disconnect).not.toHaveBeenCalled();
  });

  it("pageshow(persisted=true)かつroomが設定済みのときwsClient.disconnectは呼ばれない", async () => {
    await renderRoomProvider();

    // room を設定する
    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: { code: "ABCD", gameId: "aiuebattle", players: [], hostId: "p1", status: "waiting", gameState: null },
      });
    });

    vi.clearAllMocks(); // room 設定前の呼び出しをリセット

    act(() => {
      window.dispatchEvent(makePageShowEvent(true));
    });

    expect(mockWsClient.disconnect).not.toHaveBeenCalled();
  });
});

describe("creatingGameId", () => {
  it("createRoom中はcreatingGameIdにgameIdが設定される", async () => {
    let resolveCreate: ((v: unknown) => void) | null = null;
    (mockWsClient.createRoom as Mock).mockReturnValue(
      new Promise((resolve) => { resolveCreate = resolve; })
    );

    const { getContext } = await renderRoomProvider();

    act(() => {
      getContext().createRoom("Alice", "aiuebattle");
    });

    expect(getContext().creatingGameId).toBe("aiuebattle");

    // cleanup
    await act(async () => {
      resolveCreate?.({ code: "ABCD", playerId: "p1" });
    });
  });
});

describe("サーバーイベント - game:ended (forfeit)", () => {
  it("forfeitedByがある場合はforfeitNotificationが設定される", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      simulateServerEvent("game:ended", {
        type: "game:ended",
        result: {
          ranking: ["p1"],
          forfeitedBy: { id: "p2", name: "Bob" },
        },
      });
    });

    expect(getContext().forfeitNotification).toBe("Bob が退出したため、ゲームが終了しました");
  });

  it("forfeitedByがない場合はforfeitNotificationはnull", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      simulateServerEvent("game:ended", {
        type: "game:ended",
        result: {
          ranking: ["p1", "p2"],
        },
      });
    });

    expect(getContext().forfeitNotification).toBeNull();
  });

  it("game:endedでresultPlayersにroomのplayersスナップショットが保存される", async () => {
    const { getContext } = await renderRoomProvider();

    // まず room:updated で room を設定
    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: {
          code: "ABCD",
          gameId: "aiuebattle",
          players: [{ id: "p1", name: "Alice" }],
          hostId: "p1",
          status: "playing",
          gameState: null,
        },
      });
    });

    // game:ended を発火
    act(() => {
      simulateServerEvent("game:ended", {
        type: "game:ended",
        result: { ranking: ["p1"] },
      });
    });

    expect(getContext().resultPlayers).toEqual([{ id: "p1", name: "Alice" }]);
  });
});

describe("サーバーイベント - game:rematch-updated", () => {
  it("game:rematch-updatedでrematchRequestsが更新される", async () => {
    const { getContext } = await renderRoomProvider();

    act(() => {
      simulateServerEvent("game:rematch-updated", {
        type: "game:rematch-updated",
        playerIds: ["p1", "p2"],
      });
    });

    expect(getContext().rematchRequests).toEqual(["p1", "p2"]);
  });

  it("game:startedでrematchRequestsがリセットされる", async () => {
    const { getContext } = await renderRoomProvider();

    // まず rematch-updated で ["p1"] を設定
    act(() => {
      simulateServerEvent("game:rematch-updated", {
        type: "game:rematch-updated",
        playerIds: ["p1"],
      });
    });
    expect(getContext().rematchRequests).toEqual(["p1"]);

    // room:updated で room を設定してから game:started を発火
    act(() => {
      simulateServerEvent("room:updated", {
        type: "room:updated",
        room: {
          code: "ABCD",
          gameId: "aiuebattle",
          players: [{ id: "p1", name: "Alice" }],
          hostId: "p1",
          status: "playing",
          gameState: null,
        },
      });
    });

    act(() => {
      simulateServerEvent("game:started", {
        type: "game:started",
        state: { currentPlayerIndex: 0 },
      });
    });

    expect(getContext().rematchRequests).toEqual([]);
  });
});

describe("requestRematch", () => {
  it("requestRematchがgame:rematch-requestメッセージを送信する", async () => {
    (mockWsClient.request as Mock).mockResolvedValue({
      room: {
        code: "ABCD",
        gameId: "aiuebattle",
        players: [{ id: "p1", name: "Alice" }],
        hostId: "p1",
        status: "waiting",
        gameState: null,
      },
      playerId: "p1",
    });

    const { getContext } = await renderRoomProvider();

    // joinRoom で playerId を設定
    act(() => {
      getContext().joinRoom("ABCD", "Alice");
    });

    await waitFor(() => {
      expect(getContext().playerId).toBe("p1");
    });

    act(() => {
      getContext().requestRematch();
    });

    expect(mockWsClient.send).toHaveBeenCalledWith({ type: "game:rematch-request" });
  });

  it("requestRematchが楽観的にrematchRequestsに自分を追加する", async () => {
    (mockWsClient.request as Mock).mockResolvedValue({
      room: {
        code: "ABCD",
        gameId: "aiuebattle",
        players: [{ id: "p1", name: "Alice" }],
        hostId: "p1",
        status: "waiting",
        gameState: null,
      },
      playerId: "p1",
    });

    const { getContext } = await renderRoomProvider();

    // joinRoom で playerId を設定
    act(() => {
      getContext().joinRoom("ABCD", "Alice");
    });

    await waitFor(() => {
      expect(getContext().playerId).toBe("p1");
    });

    act(() => {
      getContext().requestRematch();
    });

    expect(getContext().rematchRequests).toContain("p1");
  });
});

describe("clearForfeitNotification", () => {
  it("clearForfeitNotificationでforfeitNotificationがnullになる", async () => {
    const { getContext } = await renderRoomProvider();

    // game:ended with forfeitedBy で通知を設定
    act(() => {
      simulateServerEvent("game:ended", {
        type: "game:ended",
        result: {
          ranking: ["p1"],
          forfeitedBy: { id: "p2", name: "Bob" },
        },
      });
    });

    expect(getContext().forfeitNotification).not.toBeNull();

    act(() => {
      getContext().clearForfeitNotification();
    });

    expect(getContext().forfeitNotification).toBeNull();
  });
});

describe("復帰時の状態更新順", () => {
  it("別ルーム、過去の手、前の対戦の更新は適用しない", async () => {
    const { getContext } = await renderRoomProvider();
    const room = { code: "ABCD", gameId: "bluffit", status: "playing", players: [], hostId: "p1", gameState: null };
    const sync = { gameInstanceId: "game1", revision: 0 };
    act(() => {
      simulateServerEvent("room:updated", { type: "room:updated", room });
      simulateServerEvent("game:started", { type: "game:started", state: { round: 1 }, sync });
    });
    const snapshot = {
      room, playerId: "p1", gameState: { round: 2 }, sync: { ...sync, revision: 4 },
      rematchRequests: [], gameResult: null, resultPlayers: null,
    };
    act(() => simulateServerEvent("session:restored", { data: snapshot }));
    expect(getContext().gameState?.state).toEqual({ round: 2 });
    const restored = getContext().gameState;
    const previous = getContext().isSessionCurrent;
    expect(previous()).toBe(true);
    mockWsClient.connectionId++;
    // 回線が開いても、自分用の復元データが届くまでは前の局面から自動送信しない。
    act(() => simulateServerEvent("room:updated", { type: "room:updated", room }));
    expect(getContext().isConnected()).toBe(true);
    expect(getContext().isSessionCurrent()).toBe(false);
    act(() => {
      simulateServerEvent("session:restored", { data: snapshot });
      simulateServerEvent("room:updated", { type: "room:updated", room });
    });
    expect(getContext().gameState).toBe(restored);
    const current = getContext().isSessionCurrent;
    expect(previous()).toBe(false);
    expect(current()).toBe(true);
    act(() => {
      simulateServerEvent("game:stateUpdated", { type: "game:stateUpdated", state: { round: 1 }, sync });
      simulateServerEvent("session:restored", { data: { ...snapshot, room: { ...room, code: "EFGH" } } });
    });
    expect(getContext().room?.code).toBe("ABCD");
    expect(getContext().gameState?.state).toEqual({ round: 2 });
    expect(getContext().isSessionCurrent).toBe(current);
    act(() => {
      simulateServerEvent("session:restored", { data: {
        ...snapshot, gameState: { round: 1 }, sync: { gameInstanceId: "game2", revision: 0 },
      } });
      simulateServerEvent("game:stateUpdated", { type: "game:stateUpdated", state: { round: 3 }, sync: snapshot.sync });
    });
    expect(getContext().gameStartCount).toBe(2);
    expect(getContext().gameState?.state).toEqual({ round: 1 });
  });
});
