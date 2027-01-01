import { getGameDefinition, type GameDefinition, type GameResult, type GameStateEntry } from "@bodobako/shared";
import { Component, Suspense, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useRoom } from "../context/RoomContext";
import { getGameUI, getPlayerColors, getSeatOrder } from "../games/registry";
import { useGameLog } from "../hooks/useGameLog";
import { useGameTabs } from "../hooks/useCompactGame";
import { useTurnSound } from "../hooks/useTurnSound";
import { APP_HEADER_HEIGHT, APP_HEADER_HEIGHT_MOBILE, GAME_SIDEBAR_WIDTH, MOBILE_TAB_BAR_HEIGHT, MOBILE_TAB_BAR_WIDTH } from "../lib/constants";
import { Z } from "../styles/tokens";
import { useGameProfiles } from "./AppHeader/hooks/useParticipantProfiles";
import { GameSidebar } from "./GameSidebar";
import { GameResultOverlay } from "./GameResultOverlay";
import { GameSidebarContent } from "./GameSidebarContent";
import { MobileTabBar } from "./MobileTabBar";
import { Action } from "./ui/Action";
import { Spinner } from "./ui/Spinner";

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
        <div className="bb flex flex-col items-center justify-center gap-4 p-8">
          <p role="alert" className="text-lg font-bold">ゲームの読み込みに失敗しました</p>
          <Action onClick={() => this.setState({ hasError: false })}>再試行</Action>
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
  const { room, gameState, playerId, gameResult, gameStartCount, resultPlayers } = useRoom();
  const profiles = useGameProfiles(resultPlayers ?? room?.players ?? null, playerId);
  const tabs = useGameTabs();
  const hasTabs = !!tabs;
  const right = tabs === "right" ? MOBILE_TAB_BAR_WIDTH : tabs ? 0 : GAME_SIDEBAR_WIDTH;
  const bottom = tabs === "bottom" ? MOBILE_TAB_BAR_HEIGHT : 0;
  const finished = !!gameResult;
  const [mobileTab, setMobileTab] = useState<"game" | "sidebar">("game");
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setExpanded(false), [finished, gameStartCount]);

  // 横持ちへの回転では選んだタブを維持し、対戦終了と再戦開始は盤面で知らせる。
  useEffect(() => {
    setMobileTab("game");
  }, [finished, gameStartCount, hasTabs]);

  // 手番通知音（条件リターンより前に呼ぶ）
  const currentTurnPlayerId = resolveCurrentPlayerId(gameState, gameResult);
  const gameUI = room ? getGameUI(room.gameId) : undefined;
  useTurnSound(currentTurnPlayerId, preview ? null : playerId, gameStartCount, gameUI?.mutedByDefault);

  // CSS変数管理
  useEffect(() => {
    if (!right) return;
    document.documentElement.style.setProperty(
      "--sidebar-right-offset",
      `${right}px`
    );
    return () => {
      document.documentElement.style.removeProperty("--sidebar-right-offset");
    };
  }, [right]);

  // ログ蓄積（フックはすべて条件リターンより前に呼ぶ）
  const logEntries = useGameLog({
    gameState,
    players: room?.players ?? [],
    roomCode: preview ? null : room?.code ?? null,
    resetKey: gameStartCount,
  });

  const playerColorMap = useMemo(() => gameState ? getPlayerColors(gameState) : undefined, [gameState]);
  if (!room) return null;
  const { Board, PlayerSlot, renderLogItemExtra } = gameUI ?? {};
  const board = gameResult?.aborted ? (
    <GameResultOverlay heading={<p className="text-balance font-bold">{gameResult.reason}</p>} />
  ) : Board ? (
    <Board key={gameStartCount} photoURLs={profiles.photoURLs} active={!tabs || mobileTab === "game"}
      preview={preview} expanded={expanded} onExpand={setExpanded} />
  ) : <div>未対応のゲーム: {room.gameId}</div>;

  const sidebarContent = (
    <GameSidebarContent
      profiles={profiles}
      logEntries={logEntries}
      PlayerSlot={PlayerSlot}
      currentTurnPlayerId={currentTurnPlayerId}
      playerColorMap={playerColorMap}
      seatOrder={gameState ? getSeatOrder(gameState) : undefined}
      renderLogItemExtra={renderLogItemExtra}
    />
  );

  const header = `var(--app-header-height, ${tabs ? APP_HEADER_HEIGHT_MOBILE : APP_HEADER_HEIGHT}px)`;
  const mobilePanel: CSSProperties = {
    position: "fixed",
    inset: `${header} ${right}px ${bottom}px 0`,
    overflowY: "auto",
    overscrollBehavior: "contain",
  };
  const boardStyle: CSSProperties & { "--game-height": string; "--game-overlay-inset"?: string } = {
    "--game-overlay-inset": tabs ? `${header} 0 ${bottom}px` : undefined,
    "--game-height": expanded ? "100dvh" : `calc(100dvh - ${header} - ${bottom}px)`,
    ...(expanded
      ? { position: "fixed", inset: 0, zIndex: Z.gameModal }
      : tabs
      ? { ...mobilePanel, visibility: mobileTab === "game" ? "visible" : "hidden" }
      : { paddingRight: GAME_SIDEBAR_WIDTH }),
  };

  // 画面を回転しても入力中の言葉や選択中のピースが消えないよう盤面を同じ位置に保つ。
  return (
    <GameErrorBoundary>
      <Suspense
        fallback={
          <div className="bb flex items-center justify-center gap-3 p-8" role="status">
            <Spinner size={22} />読み込み中…
          </div>
        }
      >
        <div
          data-game-board={room.gameId}
          className={gameUI?.supportsDarkMode || gameResult?.aborted ? "bb bg-[var(--bb-canvas)]" : undefined}
          data-expanded={expanded || undefined}
          style={boardStyle}
        >
          {board}
        </div>
        {expanded ? null : tabs ? (
          <>
            <div className="bb bg-[var(--bb-canvas)]" style={{ ...mobilePanel, visibility: mobileTab === "sidebar" ? "visible" : "hidden" }}>
              {sidebarContent}
            </div>
            <MobileTabBar position={tabs} activeTab={mobileTab} onTabChange={setMobileTab} />
          </>
        ) : (
          <GameSidebar>{sidebarContent}</GameSidebar>
        )}
      </Suspense>
    </GameErrorBoundary>
  );
}
