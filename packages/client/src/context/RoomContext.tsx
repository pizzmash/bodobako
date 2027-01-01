import {
    isGameId,
    type GameResult,
    type GameStateEntry,
    type GameSync,
    type Player,
    type RoomInfo,
    type RoomSnapshot,
    type WsServerMessage,
} from "@bodobako/shared";
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";
import { syncDebug } from "../lib/syncDebug";
import { wsClient } from "../lib/socket";
import { useAuth } from "./AuthContext";

/** Worker の本人用データを受け取る境界。未登録のゲームを盤面に渡さない。 */
function fromWire(gameId: string, state: unknown): GameStateEntry | null {
  if (state == null || !isGameId(gameId)) return null;
  return { gameId, state } as GameStateEntry;
}

const STORAGE_KEYS = {
  sessionToken: "bodobako:sessionToken",
  playerName: "bodobako:playerName",
  roomCode: "bodobako:roomCode",
  playerId: "bodobako:playerId",
} as const;

function getSessionToken(): string {
  let token = localStorage.getItem(STORAGE_KEYS.sessionToken);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEYS.sessionToken, token);
  }
  return token;
}

interface RoomContextValue {
  room: RoomInfo | null;
  playerId: string | null;
  playerName: string;
  setPlayerName: (name: string) => void;
  gameState: GameStateEntry | null;
  gameResult: GameResult | null;
  errorMsg: string | null;
  isCreatingRoom: boolean;
  creatingGameId: string | null;
  createRoom: (playerName: string, gameId: string) => void;
  joinRoom: (roomCode: string, playerName: string) => void;
  /** ルームを退出してURLをルートに戻す（Room.tsx 等の退出ボタン用） */
  leaveRoom: () => void;
  /** WS切断＋状態クリアのみ（navigate なし）。useBlocker で proceed する際に使用 */
  proceedLeave: () => void;
  /** URL の :code を元にセッション再接続 → 失敗時は joinRoom にフォールバック */
  connectToRoom: (code: string, playerName: string) => void;
  setCpuCount: (count: number) => void;
  startGame: () => void;
  sendMove: (move: unknown) => void;
  isConnected: () => boolean;
  clearError: () => void;
  gameStartCount: number;
  /** 表示中の自分用データを受け取った接続が、今も有効か。 */
  isSessionCurrent: () => boolean;
  /** game:ended 時点のプレイヤースナップショット（退出後も名前を保持） */
  resultPlayers: Player[] | null;
  /** 退出強制終了の通知メッセージ（5秒後に自動クリア） */
  forfeitNotification: string | null;
  clearForfeitNotification: () => void;
  /** 再戦希望者と自動参加するCPUのID一覧（リアルタイム更新） */
  rematchRequests: string[];
  requestRematch: () => void;
}

export const RoomContext = createContext<RoomContextValue>(null!);

export function useRoom() {
  return useContext(RoomContext);
}

const isConnected = () => wsClient.connected;

type PendingEntry =
  | { type: "create"; playerName: string; gameId: string }
  | { type: "join"; playerName: string; roomCode: string };

export function RoomProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { firebaseUser, idToken, appDisplayName, isAuthLoading, isProfileLoading } = useAuth();
  const [pendingEntry, setPendingEntry] = useState<PendingEntry | null>(null);

  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [playerName, setPlayerNameState] = useState(
    () => localStorage.getItem(STORAGE_KEYS.playerName) ?? ""
  );
  const [gameState, setGameState] = useState<GameStateEntry | null>(null);
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [gameStartCount, setGameStartCount] = useState(0);
  const [sessionConnection, setSessionConnection] = useState(0);
  const isSessionCurrent = useCallback(
    () => wsClient.connected && wsClient.connectionId === sessionConnection,
    [sessionConnection],
  );
  const [resultPlayers, setResultPlayers] = useState<Player[] | null>(null);
  const [forfeitNotification, setForfeitNotification] = useState<string | null>(null);
  const [rematchRequests, setRematchRequests] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [creatingGameId, setCreatingGameId] = useState<string | null>(null);
  /** createRoom 後、room:updated を受け取ったら navigate するためのコード */
  const pendingNavigateRef = useRef<string | null>(null);
  /** イベントハンドラ内で現在の room にアクセスするための ref */
  const roomRef = useRef<RoomInfo | null>(null);
  const syncRef = useRef<GameSync | null>(null);
  useEffect(() => { roomRef.current = room; }, [room]);
  /** WS 接続待ちポーリングの interval ID（重複起動防止用） */
  const pollingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const setPlayerName = useCallback((name: string) => {
    setPlayerNameState(name);
    localStorage.setItem(STORAGE_KEYS.playerName, name);
  }, []);

  // ログイン済みユーザーの appDisplayName を playerName に同期する。
  // localStorage に古い名前があってもログイン後は常に appDisplayName を優先する。
  useEffect(() => {
    if (appDisplayName) setPlayerName(appDisplayName);
  }, [appDisplayName, setPlayerName]);

  const saveRoomSession = useCallback((roomCode: string, pid: string) => {
    localStorage.setItem(STORAGE_KEYS.roomCode, roomCode);
    localStorage.setItem(STORAGE_KEYS.playerId, pid);
  }, []);

  const clearRoomSession = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.roomCode);
    localStorage.removeItem(STORAGE_KEYS.playerId);
  }, []);

  // iOS bfcache（バック・フォワードキャッシュ）からの復元時に古いWS状態をリセットする。
  // bfcache復元後はネットワークスタックが完全に再初期化される前にfetchが失敗する場合があるため、
  // ロビーにいるとき（room = null）は wsClient を切断して state をクリアする。
  useEffect(() => {
    const handlePageShow = (ev: PageTransitionEvent) => {
      if (!ev.persisted) return;
      // ルームに入っている状態でbfcache復元された場合はRoomPageのconnectToRoomに任せる
      // ロビーにいる場合は古い再接続ループを止める
      if (!room) {
        wsClient.disconnect();
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [room]);

  const restoreSnapshot = useCallback((data: RoomSnapshot, source: "room:join" | "session:reconnect" = "session:reconnect") => {
    const { room, playerId, gameState, gameResult, sync } = data;
    const previous = syncRef.current;
    const sameGame = previous && sync && previous.gameInstanceId === sync.gameInstanceId;
    if (sameGame && sync.revision < previous.revision) {
      syncDebug("stale", source, sync);
      return;
    }
    if (previous && sync && !sameGame) setGameStartCount((count) => count + 1);
    setSessionConnection(wsClient.connectionId);
    syncRef.current = sync ?? null;
    roomRef.current = room;
    setRoom(room);
    setPlayerId(playerId);
    // 同一状態の再適用によるログと演出の二重発火を防ぐ。
    if (!sameGame || sync.revision !== previous.revision) {
      setGameState(fromWire(room.gameId, gameState));
    }
    setGameResult(gameResult ?? null);
    setResultPlayers(gameResult ? data.resultPlayers ?? room.players : null);
    setRematchRequests(data.rematchRequests ?? []);
    setForfeitNotification(null);
    setErrorMsg(null);
    saveRoomSession(room.code, playerId);
    syncDebug("restore", source, sync);
  }, [saveRoomSession]);

  // サーバーからのpushイベント購読
  useEffect(() => {
    const onLost = () => setSessionConnection(0);
    const onRestored = (msg: { data: RoomSnapshot }) => {
      if (roomRef.current?.code === msg.data.room.code) restoreSnapshot(msg.data);
    };
    const onRoomUpdated = (msg: Extract<WsServerMessage, { type: "room:updated" }>) => {
      // flushSync で setState を即時コミットしてから navigate する。
      // これにより RoomPage マウント時に room が確実にセットされている。
      flushSync(() => {
        setRoom(msg.room);
        setIsCreatingRoom(false);
        setCreatingGameId(null);
      });
      // createRoom 後の room:updated を受け取ったタイミングで navigate（ロビーでロード表示後に遷移）
      if (pendingNavigateRef.current === msg.room.code) {
        pendingNavigateRef.current = null;
        navigate(`/room/${msg.room.code}`);
      }
    };
    // CPUの即時応答が同じ描画タイミングに届いても、差分ログに各手の視界を渡す。
    const applyFrame = (update: () => void) => {
      if (roomRef.current?.players.some(p => p.kind === "cpu")) flushSync(update);
      else update();
    };
    const onGameStarted = (msg: Extract<WsServerMessage, { type: "game:started" }>) => {
      syncRef.current = msg.sync ?? null;
      syncDebug("apply", msg.type, msg.sync);
      const gameId = roomRef.current?.gameId ?? "";
      applyFrame(() => {
        setGameState(fromWire(gameId, msg.state));
        setGameResult(null);
        setResultPlayers(null);
        setForfeitNotification(null);
        setRematchRequests([]);
        setGameStartCount((c) => c + 1);
      });
    };
    const onGameStateUpdated = (msg: Extract<WsServerMessage, { type: "game:stateUpdated" }>) => {
      const previous = syncRef.current;
      if (previous && msg.sync && (previous.gameInstanceId !== msg.sync.gameInstanceId || previous.revision >= msg.sync.revision)) {
        syncDebug("stale", msg.type, msg.sync);
        return;
      }
      syncRef.current = msg.sync ?? null;
      syncDebug("apply", msg.type, msg.sync);
      const gameId = roomRef.current?.gameId ?? "";
      applyFrame(() => setGameState(fromWire(gameId, msg.state)));
    };
    const onGameEnded = (msg: Extract<WsServerMessage, { type: "game:ended" }>) => {
      setGameResult(msg.result);
      setResultPlayers(msg.resultPlayers ?? roomRef.current?.players ?? null);
      if (msg.result.forfeitedBy) {
        setForfeitNotification(`${msg.result.forfeitedBy.name} が退出したため、ゲームが終了しました`);
      }
    };
    const onRoomLeft = (msg: Extract<WsServerMessage, { type: "room:left" }>) => {
      wsClient.disconnect();
      if (msg.reason) setErrorMsg(msg.reason);
      syncRef.current = null;
      setRematchRequests([]);
      setRoom(null);
      setPlayerId(null);
      setGameState(null);
      setGameResult(null);
      setResultPlayers(null);
      setForfeitNotification(null);
      clearRoomSession();
      navigate("/");
    };
    const onRematchUpdated = (msg: Extract<WsServerMessage, { type: "game:rematch-updated" }>) => {
      setRematchRequests(msg.playerIds);
    };
    const onError = (msg: Extract<WsServerMessage, { type: "error" }>) => {
      setErrorMsg(msg.message);
      setIsCreatingRoom(false);
      setCreatingGameId(null);
    };

    wsClient.on("session:lost", onLost);
    wsClient.on("session:restored", onRestored);
    wsClient.on("room:updated", onRoomUpdated);
    wsClient.on("game:started", onGameStarted);
    wsClient.on("game:stateUpdated", onGameStateUpdated);
    wsClient.on("game:ended", onGameEnded);
    wsClient.on("room:left", onRoomLeft);
    wsClient.on("game:rematch-updated", onRematchUpdated);
    wsClient.on("error", onError);

    return () => {
      wsClient.off("session:lost", onLost);
      wsClient.off("session:restored", onRestored);
      wsClient.off("room:updated", onRoomUpdated);
      wsClient.off("game:started", onGameStarted);
      wsClient.off("game:stateUpdated", onGameStateUpdated);
      wsClient.off("game:ended", onGameEnded);
      wsClient.off("room:left", onRoomLeft);
      wsClient.off("game:rematch-updated", onRematchUpdated);
      wsClient.off("error", onError);
    };
  }, [clearRoomSession, navigate, restoreSnapshot]);

  const createRoom = useCallback((playerName: string, gameId: string) => {
    setIsCreatingRoom(true);
    setCreatingGameId(gameId);
    setPendingEntry({ type: "create", playerName, gameId });
  }, []);

  const joinRoom = useCallback((roomCode: string, playerName: string) => {
    setPendingEntry({ type: "join", roomCode, playerName });
  }, []);

  const sendCreate = useCallback((playerName: string, gameId: string, idToken?: string) => {
    const sessionToken = getSessionToken();
    wsClient
      .createRoom({
        playerName,
        gameId,
        sessionToken,
        idToken,
      })
      .then(({ code, playerId: pid }) => {
        setPlayerId(pid);
        saveRoomSession(code, pid);
        // WebSocket接続（セッションは既にDO側で作成済み）
        wsClient.connect(code, sessionToken);
        setSessionConnection(wsClient.connectionId);
        // navigate は room:updated 受信後に行う（ロビーでロード中モーダルを表示したままにする）
        pendingNavigateRef.current = code;
      })
      .catch((err: unknown) => {
        setIsCreatingRoom(false);
        setCreatingGameId(null);
        const msg =
          typeof err === "string"
            ? err
            : err instanceof Error
              ? err.message ?? "ルーム作成に失敗しました"
              : "ルーム作成に失敗しました";
        setErrorMsg(msg);
      });
  }, [saveRoomSession]);

  const sendJoin = useCallback((roomCode: string, playerName: string, idToken?: string) => {
    const sessionToken = getSessionToken();
    const reqId = crypto.randomUUID();

    // まずWS接続してからroom:joinメッセージを送る
    wsClient.connect(roomCode, sessionToken);

    const tryJoin = () => {
      wsClient
        .request<RoomSnapshot>({
          type: "room:join",
          reqId,
          roomCode,
          playerName,
          sessionToken,
          idToken,
        })
        .then((data) => {
          const alreadyOnPage = window.location.pathname === `/room/${roomCode}`;
          flushSync(() => restoreSnapshot(data, "room:join"));
          navigate(`/room/${roomCode}`, { replace: alreadyOnPage });
        })
        .catch((err: unknown) => {
          wsClient.disconnect();
          const msg =
            typeof err === "string"
              ? err
              : err instanceof Error
                ? err.message
                : "参加に失敗しました";
          setErrorMsg(msg);
        });
    };

    if (wsClient.connected) {
      tryJoin();
    } else {
      let waited = 0;
      if (pollingIntervalRef.current !== null) clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = setInterval(() => {
        waited += 100;
        if (wsClient.connected) {
          clearInterval(pollingIntervalRef.current!);
          pollingIntervalRef.current = null;
          tryJoin();
        } else if (waited >= 5000) {
          clearInterval(pollingIntervalRef.current!);
          pollingIntervalRef.current = null;
          wsClient.disconnect();
          setErrorMsg("接続タイムアウトしました");
        }
      }, 100);
    }
  }, [restoreSnapshot, navigate]);

  // 保存名があっても、認証の復元中にゲストとして席を作らない。
  // 既存の席への復帰には不要なので、新規の作成・参加だけを待たせる。
  useEffect(() => {
    if (!pendingEntry || isAuthLoading || isProfileLoading) return;
    setPendingEntry(null);
    if (firebaseUser && !idToken) {
      setIsCreatingRoom(false);
      setCreatingGameId(null);
      setErrorMsg("ログイン情報を取得できませんでした。ページを再読み込みして、もう一度お試しください。");
      return;
    }
    const name = appDisplayName || pendingEntry.playerName;
    if (pendingEntry.type === "create") {
      sendCreate(name, pendingEntry.gameId, idToken ?? undefined);
    } else {
      sendJoin(pendingEntry.roomCode, name, idToken ?? undefined);
    }
  }, [pendingEntry, isAuthLoading, isProfileLoading, firebaseUser, appDisplayName, idToken, sendCreate, sendJoin]);

  /** ナビゲートなしでルーム状態をクリア（useBlocker の proceed 前に呼ぶ用） */
  const proceedLeave = useCallback(() => {
    setPendingEntry(null);
    wsClient.send({ type: "room:leave" });
    wsClient.disconnect();
    syncRef.current = null;
    setRematchRequests([]);
    setRoom(null);
    setPlayerId(null);
    setGameState(null);
    setGameResult(null);
    setResultPlayers(null);
    setForfeitNotification(null);
    setIsCreatingRoom(false);
    setCreatingGameId(null);
    clearRoomSession();
  }, [clearRoomSession]);

  /** ルームを退出して / へ戻る */
  const leaveRoom = useCallback(() => {
    proceedLeave();
    navigate("/");
  }, [proceedLeave, navigate]);

  /**
   * /room/:code ページがマウントされた際に呼ぶ。
   * localStorage のセッショントークンで再接続を試み、
   * 失敗した場合は joinRoom にフォールバックする。
   */
  const connectToRoom = useCallback(
    (code: string, pName: string) => {
      const sessionToken = localStorage.getItem(STORAGE_KEYS.sessionToken);

      const doJoin = () => joinRoom(code, pName);

      if (!sessionToken) {
        doJoin();
        return;
      }

      // セッション再接続を試みる
      wsClient.connect(code, sessionToken);

      const reqId = crypto.randomUUID();
      const attemptReconnect = () => {
        wsClient
          .request<RoomSnapshot>({ type: "session:reconnect", reqId, sessionToken })
          .then(restoreSnapshot)
          .catch(() => {
            wsClient.disconnect();
            clearRoomSession();
            doJoin();
          });
      };

      if (wsClient.connected) {
        attemptReconnect();
      } else {
        let waited = 0;
        if (pollingIntervalRef.current !== null) clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = setInterval(() => {
          waited += 100;
          if (wsClient.connected) {
            clearInterval(pollingIntervalRef.current!);
            pollingIntervalRef.current = null;
            attemptReconnect();
          } else if (waited >= 2000) {
            clearInterval(pollingIntervalRef.current!);
            pollingIntervalRef.current = null;
            wsClient.disconnect();
            clearRoomSession();
            doJoin();
          }
        }, 100);
      }
    },
    [restoreSnapshot, clearRoomSession, joinRoom],
  );

  const setCpuCount = useCallback((count: number) => {
    if (!wsClient.connected) {
      setErrorMsg("再接続してからCPUの人数を変更してください。");
      return;
    }
    setErrorMsg(null);
    wsClient.send({ type: "room:set-cpu-count", count });
  }, []);

  const startGame = useCallback(() => {
    wsClient.send({ type: "game:start" });
  }, []);

  const sendMove = useCallback((move: unknown) => {
    wsClient.send({ type: "game:move", move });
  }, []);

  const clearError = useCallback(() => setErrorMsg(null), []);

  const clearForfeitNotification = useCallback(() => setForfeitNotification(null), []);

  const requestRematch = useCallback(() => {
    wsClient.send({ type: "game:rematch-request" });
    if (playerId) {
      setRematchRequests((prev) => prev.includes(playerId) ? prev : [...prev, playerId]);
    }
  }, [playerId]);

  return (
    <RoomContext.Provider
      value={{
        room,
        playerId,
        playerName,
        setPlayerName,
        gameState,
        gameResult,
        errorMsg,
        isCreatingRoom,
        creatingGameId,
        createRoom,
        joinRoom,
        leaveRoom,
        proceedLeave,
        connectToRoom,
        setCpuCount,
        startGame,
        sendMove,
        isConnected,
        clearError,
        gameStartCount,
        isSessionCurrent,
        resultPlayers,
        forfeitNotification,
        clearForfeitNotification,
        rematchRequests,
        requestRematch,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
}
