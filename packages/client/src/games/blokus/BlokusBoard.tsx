import type { BlokusState, RoomInfo } from "@bodobako/shared";
import { boardToGrid } from "@bodobako/shared";
import { useMemo } from "react";
import { useRoom } from "../../context/RoomContext";
import { useCompactGame } from "../../hooks/useCompactGame";
import { BlokusMainBoard } from "./BlokusMainBoard";
import { BlokusPieceControls } from "./BlokusPieceControls";
import { BlokusPiecePalette } from "./BlokusPiecePalette";
import { BlokusResult } from "./BlokusResult";
import { BlokusTable } from "./BlokusTable";
import { BOARD_PX } from "./constants";
import { useBlokusDerivedState } from "./hooks/useBlokusDerivedState";
import { useBlokusInteraction } from "./hooks/useBlokusInteraction";

export function BlokusBoard() {
  const { gameState, room, playerId, gameStartCount } = useRoom();
  if (gameState?.gameId !== "blokus" || !room || !playerId) return null;
  return <BoardContent key={gameStartCount} state={gameState.state} room={room} playerId={playerId} />;
}

function BoardContent({ state, room, playerId }: { state: BlokusState; room: RoomInfo; playerId: string }) {
  const { sendMove } = useRoom();
  // ボード幅 + 操作パネル + 列間の余白。サイドバーに隠れる前に切り替える。
  const compact = useCompactGame(BOARD_PX + 290 + 16);
  const interaction = useBlokusInteraction({ state, playerId, sendMove, compact });
  const { isMyTurn, selectedPieceId, variantIndex } = interaction;
  const { myColorIndices, turnPlayerName } = useBlokusDerivedState({ state, playerId, room });
  const grid = useMemo(() => boardToGrid(state), [state]);
  const lastMoveCells = useMemo(
    () => new Set((state.lastMove?.cells ?? []).map(([r, c]) => `${r},${c}`)),
    [state.lastMove],
  );

  return (
    <>
      <BlokusTable
        key={compact ? state.currentColorIndex : "desktop"}
        state={state}
        myColorIndices={myColorIndices}
        turnPlayerName={turnPlayerName}
        interaction={interaction}
        desktopPanel={(
          <>
            <BlokusPieceControls
              selectedPieceId={selectedPieceId}
              variantIndex={variantIndex}
              colorIndex={state.currentColorIndex}
              onRotate={interaction.handleRotate}
              onFlip={interaction.handleFlip}
            />
            <BlokusPiecePalette
              state={state}
              myColorIndices={myColorIndices}
              activeColorIndex={state.currentColorIndex}
              selectedPieceId={selectedPieceId}
              isMyTurn={isMyTurn}
              onSelectPiece={interaction.handleSelectPiece}
            />
          </>
        )}
      >
        <BlokusMainBoard
          grid={grid}
          selectedPieceId={selectedPieceId}
          validCenterSet={interaction.validCenterSet}
          ghostCells={interaction.ghostCells}
          isGhostValid={interaction.isGhostValid}
          isMyTurn={isMyTurn}
          activeColorIndex={state.currentColorIndex}
          lastMoveCells={lastMoveCells}
          onCellClick={interaction.handleBoardClick}
          onCellHover={interaction.handleCellHover}
          onBoardLeave={interaction.handleBoardLeave}
        />
      </BlokusTable>
      <BlokusResult />
    </>
  );
}
