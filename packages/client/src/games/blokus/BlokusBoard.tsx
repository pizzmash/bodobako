import type { BlokusState } from "@bodobako/shared";
import { useRoom } from "../../context/RoomContext";
import { useCompactGame } from "../../hooks/useCompactGame";
import { BlokusMainBoard } from "./BlokusMainBoard";
import { BlokusTable } from "./BlokusTable";
import { useBlokusInteraction } from "./hooks/useBlokusInteraction";

export function BlokusBoard() {
  const { gameState, playerId } = useRoom();
  if (gameState?.gameId !== "blokus" || !playerId) return null;
  return <BoardContent state={gameState.state} playerId={playerId} />;
}

function BoardContent({ state, playerId }: { state: BlokusState; playerId: string }) {
  const { sendMove } = useRoom();
  // 盤の表示サイズにかかわらず、従来と同じ幅からクリックで確定する。
  const compact = useCompactGame(916);
  const interaction = useBlokusInteraction({ state, playerId, sendMove, compact });
  return (
    <BlokusTable key={compact ? state.currentColorIndex : "desktop"} state={state} interaction={interaction}>
      <BlokusMainBoard state={state} interaction={interaction} />
    </BlokusTable>
  );
}
