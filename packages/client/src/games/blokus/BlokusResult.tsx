import { computePlayerRemainingCells, getGameDefinition, trigonComputePlayerScore } from "@bodobako/shared";
import { GameRankingResult } from "../../components/GameRankingResult";
import { GameResultOverlay } from "../../components/GameResultOverlay";
import { useRoom } from "../../context/RoomContext";
import { BLOKUS_COLORS } from "./constants";

export function BlokusResult() {
  const { gameState, gameResult, room, playerId, resultPlayers, startGame, leaveRoom, rematchRequests, requestRematch } = useRoom();
  if (!room || !playerId || !gameResult || (gameState?.gameId !== "blokus" && gameState?.gameId !== "blokus-trigon")) return null;
  const common = {
    playerId, rematchRequests,
    minPlayers: getGameDefinition(room.gameId)?.minPlayers,
    onLeave: leaveRoom,
    onRematchRequest: requestRematch,
  };

  if (!gameResult.ranking) return <GameResultOverlay background="rgba(0,0,0,0.5)" />;

  return (
    <GameRankingResult
      {...common}
      ranking={gameResult.ranking}
      room={room}
      players={resultPlayers ?? undefined}
      accentColor={BLOKUS_COLORS[0].fill}
      renderPlayerDetail={id => {
        const index = gameState.state.playerIds.indexOf(id);
        if (index < 0) return null;
        return gameState.gameId === "blokus"
          ? `残り ${computePlayerRemainingCells(gameState.state, index)}マス`
          : `${-trigonComputePlayerScore(gameState.state, index)}pt`;
      }}
      onRestart={startGame}
    />
  );
}
