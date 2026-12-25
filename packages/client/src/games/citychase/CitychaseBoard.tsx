import { citychaseDefinition, type CitychaseMove } from "@bodobako/shared";
import { GameResultCard } from "../../components/GameResultCard";
import { GameResultOverlay } from "../../components/GameResultOverlay";
import { useRoom } from "../../context/RoomContext";
import { GameBoard } from "./GameBoard";
import { RoleSelect } from "./RoleSelect";
import "./board.css";

export function CitychaseBoard() {
  const { gameState, playerId, sendMove, gameResult, room, startGame, leaveRoom, resultPlayers, rematchRequests, requestRematch } = useRoom();
  if (gameState?.gameId !== "citychase" || !playerId || !room) return null;
  if (gameResult && (gameResult.forfeitedBy || !gameState.state.finished)) return <GameResultOverlay />;

  const { state } = gameState;
  const move = (action: CitychaseMove) => sendMove(action);
  const players = resultPlayers ?? room.players;
  const policeWin = state.winningSide === "police";
  const result = gameResult && (
    <GameResultCard
      result={policeWin !== state.isCriminal ? "win" : "lose"}
      winnerName={policeWin ? "警察陣営" : players.find(p => p.id === state.criminalId)?.name}
      playerId={playerId}
      resultPlayers={players}
      isHost={room.hostId === playerId}
      minPlayers={citychaseDefinition.minPlayers}
      onRematch={startGame}
      onLeave={leaveRoom}
      rematchRequests={rematchRequests}
      onRematchRequest={requestRematch}
    />
  );

  return (
    <div className="cc-night">
      {state.phase === "role-select" ? (
        <RoleSelect state={state} playerId={playerId} players={players} onAssign={targetId => move({ type: "assign-criminal", targetId })} />
      ) : (
        <GameBoard state={state} playerId={playerId} players={players} onMove={move} result={result} />
      )}
    </div>
  );
}
