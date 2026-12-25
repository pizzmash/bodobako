import type { BlokusTrigonState, RoomInfo } from "@bodobako/shared";
import { trigonBoardToGrid } from "@bodobako/shared";
import { useMemo } from "react";
import { useRoom } from "../../context/RoomContext";
import { useCompactGame } from "../../hooks/useCompactGame";
import { BlokusResult } from "../blokus/BlokusResult";
import { BlokusTable } from "../blokus/BlokusTable";
import { useBlokusDerivedState } from "../blokus/hooks/useBlokusDerivedState";
import { BlokusTrigonMainBoard } from "./BlokusTrigonMainBoard";
import { BlokusTrigonPieceControls } from "./BlokusTrigonPieceControls";
import { BlokusTrigonPiecePalette } from "./BlokusTrigonPiecePalette";
import { BOARD_PX } from "./constants";
import { useBlokusTrigonInteraction } from "./hooks/useBlokusTrigonInteraction";

export function BlokusTrigonBoard() {
  const { gameState, room, playerId, gameStartCount } = useRoom();
  if (gameState?.gameId !== "blokus-trigon" || !room || !playerId) return null;
  return <BoardContent key={gameStartCount} state={gameState.state} room={room} playerId={playerId} />;
}

function BoardContent({ state, room, playerId }: { state: BlokusTrigonState; room: RoomInfo; playerId: string }) {
  const { sendMove } = useRoom();
  // ボード幅 + 操作パネル + 列間の余白。サイドバーに隠れる前に切り替える。
  const compact = useCompactGame(BOARD_PX + 290 + 16);
  const interaction = useBlokusTrigonInteraction({ state, playerId, sendMove, compact });
  const { isMyTurn, selectedPieceId, variantIndex } = interaction;
  const { myColorIndices, turnPlayerName } = useBlokusDerivedState({ state, playerId, room });
  const grid = useMemo(() => trigonBoardToGrid(state), [state]);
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
            <BlokusTrigonPieceControls
              selectedPieceId={selectedPieceId}
              variantIndex={variantIndex}
              colorIndex={state.currentColorIndex}
              onRotate={interaction.handleRotate}
              onFlip={interaction.handleFlip}
            />
            <BlokusTrigonPiecePalette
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
        <BlokusTrigonMainBoard
          grid={grid}
          selectedPieceId={selectedPieceId}
          validCenterSet={interaction.validCenterSet}
          ghostCells={interaction.ghostCells}
          isGhostValid={interaction.isGhostValid}
          isMyTurn={isMyTurn}
          activeColorIndex={state.currentColorIndex}
          lastMoveCells={lastMoveCells}
          numColors={state.numColors}
          borderRestriction={state.borderRestriction}
          onCellClick={interaction.handleBoardClick}
          onCellHover={interaction.handleCellHover}
          onBoardLeave={interaction.handleBoardLeave}
        />
      </BlokusTable>
      <BlokusResult />
    </>
  );
}
