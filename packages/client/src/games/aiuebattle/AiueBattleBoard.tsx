import { getGameDefinition, type AiueBattleMove } from "@bodobako/shared";
import { GameResultCard } from "../../components/GameResultCard";
import { useRoom } from "../../context/RoomContext";
import { BattleBoard } from "./BattleBoard";
import { TopicSelect } from "./TopicSelect";
import { WordInput } from "./WordInput";
import "./styles.css";

export function AiueBattleBoard() {
  const { gameState, playerId, sendMove, gameResult, room, startGame, leaveRoom, resultPlayers, rematchRequests, requestRematch } = useRoom();
  if (gameState?.gameId !== "aiuebattle" || !playerId || !room) return null;

  const { state } = gameState;
  const players = resultPlayers ?? room.players;
  const move = (action: AiueBattleMove) => sendMove(action);
  const winner = gameResult?.ranking?.[0];
  const resultCard = gameResult && (
    <GameResultCard
      result={winner === playerId ? "win" : "lose"}
      winnerName={players.find(p => p.id === winner)?.name ?? "?"}
      isHost={playerId === room.hostId}
      onRematch={startGame}
      onLeave={leaveRoom}
      playerId={playerId}
      rematchRequests={rematchRequests}
      resultPlayers={players}
      minPlayers={getGameDefinition(room.gameId)?.minPlayers ?? 2}
      onRematchRequest={requestRematch}
    />
  );

  return (
    <div className="ab-desk">
      <div className="ab-edge" aria-hidden />
      {state.phase === "battle" ? (
        <BattleBoard state={state} playerId={playerId} players={players} onAttack={charIndex => move({ type: "attack", charIndex })}
          resultCard={resultCard} ranking={gameResult?.ranking} />
      ) : resultCard ? (
        <div className="mx-auto max-w-md px-3">{resultCard}</div>
      ) : state.phase === "topic-select" ? (
        <TopicSelect
          selector={playerId === state.topicSelectorId ? undefined : players.find(p => p.id === state.topicSelectorId)?.name ?? "相手"}
          onChoose={topic => move({ type: "select-topic", topic })}
        />
      ) : (
        <WordInput state={state} playerId={playerId} players={players} onSubmit={word => move({ type: "submit-word", word })} />
      )}
    </div>
  );
}
