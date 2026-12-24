import { getGameDefinition, type GameDefinition, type GameResult, type GameStateEntry } from "@bodobako/shared";
import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRoom } from "../context/RoomContext";
import { getGameUI, getPlayerColors } from "../games/registry";
import { useGameLog } from "../hooks/useGameLog";
import { useIsMobile } from "../hooks/useIsMobile";
import { useTurnSound } from "../hooks/useTurnSound";
import { APP_HEADER_HEIGHT_MOBILE, GAME_SIDEBAR_WIDTH, MOBILE_TAB_BAR_HEIGHT } from "../lib/constants";
import { GameSidebar } from "./GameSidebar";
import { GameSidebarContent } from "./GameSidebarContent";
import { MobileTabBar } from "./MobileTabBar";

class GameErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-8 text-gray-500">
          <p className="text-lg font-semibold mb-2">ゲームの読み込みに失敗しました</p>
          <button
            className="mt-4 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium"
            onClick={() => this.setState({ hasError: false })}
          >
            再試行
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/** ゲームの現在の手番プレイヤーIDを解決する。ゲーム終了時はnullを返す。 */
function resolveCurrentPlayerId(
  gameState: GameStateEntry | null,
  gameResult: GameResult | null
): string | null {
  if (gameResult !== null) return null;
  if (!gameState) return null;
  try {
    const def: GameDefinition = getGameDefinition(gameState.gameId);
    return def.getCurrentPlayerId(gameState.state);
  } catch {
    return null;
  }
}

export function GameView({ preview = false }: { preview?: boolean }) {
  const { room, gameState, playerId, gameResult, gameStartCount } = useRoom();
  const isMobile = useIsMobile();
  const [mobileTab, setMobileTab] = useState<"game" | "sidebar">("game");

  // 手番通知音（条件リターンより前に呼ぶ）
  const currentTurnPlayerId = resolveCurrentPlayerId(gameState, gameResult);
  useTurnSound(currentTurnPlayerId, preview ? null : playerId, gameStartCount);

  // CSS変数管理
  useEffect(() => {
    if (isMobile) return;
    document.documentElement.style.setProperty(
      "--sidebar-right-offset",
      `${GAME_SIDEBAR_WIDTH}px`
    );
    return () => {
      document.documentElement.style.removeProperty("--sidebar-right-offset");
    };
  }, [isMobile]);

  // ログ蓄積（フックはすべて条件リターンより前に呼ぶ）
  const logEntries = useGameLog({
    gameState,
    players: room?.players ?? [],
    roomCode: preview ? null : room?.code ?? null,
    resetKey: gameStartCount,
  });

  const playerColorMap = useMemo(() => gameState ? getPlayerColors(gameState) : undefined, [gameState]);
  if (!room) return null;
  const { Board, PlayerSlot, renderLogItemExtra } = getGameUI(room.gameId) ?? {};
  const board = Board ? <Board /> : <div>未対応のゲーム: {room.gameId}</div>;

  const sidebarContent = (
    <GameSidebarContent
      logEntries={logEntries}
      PlayerSlot={PlayerSlot}
      currentTurnPlayerId={currentTurnPlayerId}
      playerColorMap={playerColorMap}
      renderLogItemExtra={renderLogItemExtra}
    />
  );

  if (isMobile) {
    return (
      <GameErrorBoundary>
        <Suspense
          fallback={
            <div className="flex items-center justify-center h-full text-gray-400 text-sm">
              読み込み中...
            </div>
          }
        >
          <div
            style={{
              position: "fixed",
              top: APP_HEADER_HEIGHT_MOBILE,
              left: 0,
              right: 0,
              bottom: MOBILE_TAB_BAR_HEIGHT,
              overflow: "hidden",
            }}
          >
            <div
              data-game-board={room.gameId}
              style={{
                position: "absolute",
                inset: 0,
                visibility: mobileTab === "game" ? "visible" : "hidden",
                overflowY: "auto",
                WebkitOverflowScrolling: "touch",
              }}
            >
              {board}
            </div>
            <div
              style={{
                position: "absolute",
                inset: 0,
                visibility: mobileTab === "sidebar" ? "visible" : "hidden",
                overflowY: "auto",
              }}
            >
              {sidebarContent}
            </div>
          </div>
          <MobileTabBar activeTab={mobileTab} onTabChange={setMobileTab} />
        </Suspense>
      </GameErrorBoundary>
    );
  }

  return (
    <GameErrorBoundary>
      <Suspense
        fallback={
          <div className="flex items-center justify-center h-full text-gray-400 text-sm">
            読み込み中...
          </div>
        }
      >
        {/* サイドバー幅分の右余白をラッパーで確保（通常フローのゲーム向け） */}
        {/* position:fixed のゲームは CSS var --sidebar-right-offset で個別対応済み */}
        <div data-game-board={room.gameId} style={{ paddingRight: "var(--sidebar-right-offset, 0px)" }}>
          {board}
        </div>
        <GameSidebar>{sidebarContent}</GameSidebar>
      </Suspense>
    </GameErrorBoundary>
  );
}
