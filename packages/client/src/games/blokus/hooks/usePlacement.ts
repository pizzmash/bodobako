import type { BlokusMove, PieceDefinition, Placement, TrigonPieceDefinition } from "@bodobako/shared";
import { useCallback, useMemo, useState } from "react";

interface Cell {
  row: number;
  col: number;
}

interface Options<State, Piece> {
  state: State;
  isMyTurn: boolean;
  compact: boolean;
  pieces: readonly Piece[];
  getPlacements: (state: State, color: number, id: number) => Placement[];
  rotate: (piece: Piece, variant: number) => number;
  flip: (piece: Piece, variant: number) => number;
  sendMove: (move: BlokusMove) => void;
}

/** 四角・三角で共通の選択と確定。合法手の列挙と向きの変換は各ゲームに任せる。 */
export function usePlacement<
  State extends { currentColorIndex: number },
  Piece extends PieceDefinition | TrigonPieceDefinition,
>({ state, isMyTurn, compact, pieces, getPlacements, rotate, flip, sendMove }: Options<State, Piece>) {
  const [selectedPieceId, selectPiece] = useState<number | null>(null);
  const [orientation, setOrientation] = useState<number | null>(null);
  const [hover, setHover] = useState<Cell | null>(null);
  const [target, setTarget] = useState<Cell | null>(null);
  const piece = selectedPieceId === null ? undefined : pieces[selectedPieceId];
  const placements = useMemo(
    () => !isMyTurn || !piece ? [] : getPlacements(state, state.currentColorIndex, piece.id),
    [state, isMyTurn, piece, getPlacements],
  );
  // 狭い盤面では、候補がない向きから始めず、最初に置ける向きを表示。
  const firstVariant = placements[0]?.variantIndex ?? 0;
  const variantIndex = orientation ?? (compact ? firstVariant : 0);
  const candidates = useMemo(
    () => placements
      .filter(p => p.variantIndex === variantIndex)
      .sort((a, b) => a.row - b.row || a.col - b.col),
    [placements, variantIndex],
  );
  const validCenterSet = useMemo(
    () => new Set(candidates.map(p => `${p.row},${p.col}`)),
    [candidates],
  );
  const candidateIndex = candidates.findIndex(p => p.row === target?.row && p.col === target.col);
  const center = compact ? candidates[candidateIndex] : hover;
  const isGhostValid = !!center && validCenterSet.has(`${center.row},${center.col}`);
  const ghostCells = useMemo(() => {
    const cells = new Set<string>();
    if (!piece || !center) return cells;
    const variant = piece.variants[variantIndex];
    if ("baseParity" in variant && variant.baseParity !== (center.row + center.col) % 2) return cells;
    for (const [dr, dc] of variant.cells) {
      cells.add(`${center.row + dr},${center.col + dc}`);
    }
    return cells;
  }, [piece, center, variantIndex]);

  const handleSelectPiece = useCallback((pieceId: number | null) => {
    selectPiece(previous => pieceId === previous ? null : pieceId);
    setOrientation(null);
    setTarget(null);
    setHover(null);
  }, []);

  const changeVariant = (next: number) => {
    setOrientation(next);
    if (!target) return;
    // 向きを変えても同じ位置に置けるときだけ選択を維持。別の候補を勝手に確定させない。
    if (!placements.some(p => p.variantIndex === next && p.row === target.row && p.col === target.col)) {
      setTarget(null);
    }
  };

  const place = (cell: Cell | undefined) => {
    if (!isMyTurn || !piece || !cell || !validCenterSet.has(`${cell.row},${cell.col}`)) return;
    sendMove({ pieceId: piece.id, variantIndex, row: cell.row, col: cell.col });
    handleSelectPiece(null);
  };

  const stepCandidate = (delta: 1 | -1) => {
    const count = candidates.length;
    if (!count) return;
    const index = candidateIndex < 0 && delta < 0 ? 0 : candidateIndex;
    setTarget(candidates[(index + delta + count) % count]);
  };

  const rotated = piece ? rotate(piece, variantIndex) : variantIndex;
  const flipped = piece ? flip(piece, variantIndex) : variantIndex;

  return {
    compact,
    selectedPieceId,
    variantIndex,
    isMyTurn,
    validCenterSet,
    ghostCells,
    isGhostValid,
    candidates,
    candidateIndex,
    canRotate: rotated !== variantIndex,
    canFlip: flipped !== variantIndex,
    handleSelectPiece,
    handleRotate: () => changeVariant(rotated),
    handleFlip: () => changeVariant(flipped),
    resetOrientation: () => changeVariant(firstVariant),
    handleBoardClick: (row: number, col: number) => { if (!compact) place({ row, col }); },
    handleCellHover: (row: number, col: number) => {
      if (compact || !piece) return;
      setHover(previous => previous?.row === row && previous.col === col ? previous : { row, col });
    },
    handleBoardLeave: () => setHover(null),
    setTarget,
    stepCandidate,
    confirm: () => place(candidates[candidateIndex]),
  };
}

export type PlacementControls = ReturnType<typeof usePlacement>;
