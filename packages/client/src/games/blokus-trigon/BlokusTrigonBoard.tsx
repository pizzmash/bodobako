import type { BlokusTrigonState } from "@bodobako/shared";
import { useRoom } from "../../context/RoomContext";
import { useCompactGame } from "../../hooks/useCompactGame";
import { BlokusTable } from "../blokus/BlokusTable";
import { BlokusTrigonMainBoard } from "./BlokusTrigonMainBoard";
import { useBlokusTrigonInteraction } from "./hooks/useBlokusTrigonInteraction";

export function BlokusTrigonBoard() {
  const { gameState, playerId } = useRoom();
  if (gameState?.gameId !== "blokus-trigon" || !playerId) return null;
  return <BoardContent state={gameState.state} playerId={playerId} />;
}

function BoardContent({ state, playerId }: { state: BlokusTrigonState; playerId: string }) {
  const { sendMove } = useRoom();
  const compact = useCompactGame(718);
  const interaction = useBlokusTrigonInteraction({ state, playerId, sendMove, compact });
  return (
    <BlokusTable key={compact ? state.currentColorIndex : "desktop"} state={state} interaction={interaction}>
      <BlokusTrigonMainBoard state={state} interaction={interaction} />
    </BlokusTable>
  );
}
