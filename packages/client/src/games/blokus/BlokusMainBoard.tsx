import { BLOKUS_BOARD_SIZE, START_CORNERS, boardToGrid, type BlokusState } from "@bodobako/shared";
import { memo, useId } from "react";
import { GhostPiece, PlacedPieces, StartMark, TileFinishes } from "./BlokusTiles";
import { BLOKUS_COLORS, BOARD_PADDING, BOARD_PX, CELL_SIZE } from "./constants";
import type { PlacementControls } from "./hooks/usePlacement";

interface Props {
  state: BlokusState;
  interaction: PlacementControls;
}

const axis = (n: number) => BOARD_PADDING + CELL_SIZE * n;
const side = CELL_SIZE - 1.6;

/** ホバー中は盤を描き直さず、仮置きのレイヤーだけを更新する。 */
const SquareGrid = memo(function SquareGrid({ state, id }: { state: BlokusState; id: string }) {
  const grid = boardToGrid(state);
  return (
    <>
      <TileFinishes id={id} />
      <clipPath id={`${id}-playfield`}>
        <rect x={BOARD_PADDING} y={BOARD_PADDING} width={CELL_SIZE * BLOKUS_BOARD_SIZE} height={CELL_SIZE * BLOKUS_BOARD_SIZE} />
      </clipPath>
      <rect x=".5" y=".5" width={BOARD_PX - 1} height={BOARD_PX - 1} rx="17"
        fill={`url(#${id}-rim)`} stroke="var(--blk-edge)" />
      <rect x={BOARD_PADDING - 1} y={BOARD_PADDING - 1}
        width={CELL_SIZE * BLOKUS_BOARD_SIZE + 2} height={CELL_SIZE * BLOKUS_BOARD_SIZE + 2}
        rx="7" fill="var(--blk-grid)" />
      {grid.map((row, r) => row.map((v, c) => !v && (
        <rect key={`${r},${c}`} x={axis(c) + .8} y={axis(r) + .8} width={side} height={side}
          rx="3" fill={`url(#${id}-cell)`}
          stroke="var(--blk-cell-edge)" strokeWidth=".7" />
      )))}
      {START_CORNERS.map(([row, col], ci) => !grid[row][col] && (
        <StartMark key={ci} x={axis(col + .5)} y={axis(row + .5)} radius={6.4}
          color={BLOKUS_COLORS[ci].fill} active={ci === state.currentColorIndex} />
      ))}
      <PlacedPieces state={state} grid={grid} id={id} />
    </>
  );
});

export function BlokusMainBoard({ state, interaction }: Props) {
  const id = useId();
  return (
    <svg className="blk-main-board select-none" viewBox={`0 0 ${BOARD_PX} ${BOARD_PX}`} aria-hidden>
      <SquareGrid state={state} id={id} />
      <GhostPiece state={state} interaction={interaction} id={id} />
    </svg>
  );
}
