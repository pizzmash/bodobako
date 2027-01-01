import { getGameDefinition } from "@bodobako/shared";
import { Bot } from "lucide-react";
import type { ReactNode } from "react";
import { useRoom } from "../context/RoomContext";
import { useGameTabs } from "../hooks/useCompactGame";
import { Z } from "../styles/tokens";
import { GameResultCard } from "./GameResultCard";

/** 1位が勝者になるゲームの結果。高さが足りないときは上端からスクロールできる。 */
export function GameResultOverlay({ background = "rgba(15,23,42,0.34)", heading, rematchUnavailableReason, children }: {
  background?: string;
  heading?: ReactNode;
  rematchUnavailableReason?: string;
  children?: ReactNode;
}) {
  const {
    room, playerId, gameResult, resultPlayers, startGame, leaveRoom, rematchRequests, requestRematch,
  } = useRoom();
  const landscape = useGameTabs() === "right";
  if (!room || !playerId || !gameResult) return null;
  const players = resultPlayers ?? room.players;
  const winner = gameResult.ranking?.[0];
  const winnerPlayer = players.find(p => p.id === winner);
  return (
    <div
      className="fixed flex justify-center overflow-y-auto overscroll-contain p-4"
      style={{
        background,
        paddingBlock: children ? 8 : undefined,
        inset: "var(--game-overlay-inset, 0)",
        paddingRight: "calc(16px + var(--sidebar-right-offset, 0px))",
        zIndex: Z.overlay,
      }}
    >
      <div className={landscape && children
        ? "my-auto grid w-full max-w-[760px] grid-cols-2 items-center gap-3"
        : "my-auto w-full max-w-[420px]"}>
        {children}
        <GameResultCard
          heading={heading}
          rematchUnavailableReason={rematchUnavailableReason}
          result={!winner ? "draw" : winner === playerId ? "win" : "lose"}
          winnerName={winnerPlayer?.kind === "cpu"
            ? <><Bot size={20} role="img" aria-label="CPU" className="mr-1 inline" />{winnerPlayer.name}</>
            : winnerPlayer?.name}
          isHost={room.hostId === playerId}
          onRematch={startGame}
          onLeave={leaveRoom}
          playerId={playerId}
          rematchRequests={rematchRequests}
          resultPlayers={players}
          minPlayers={getGameDefinition(room.gameId)?.minPlayers}
          onRematchRequest={requestRematch}
        />
      </div>
    </div>
  );
}
