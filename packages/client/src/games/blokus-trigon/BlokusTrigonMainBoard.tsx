import {
  ROW_RANGES, START_POSITIONS, START_POSITIONS_3P, isTrigonBorderCell,
  trigonBoardToGrid, type BlokusTrigonState,
} from "@bodobako/shared";
import { memo, useId } from "react";
import { GhostPiece, PlacedPieces, StartMark, TileFinishes } from "../blokus/BlokusTiles";
import { BLOKUS_COLORS } from "../blokus/constants";
import type { PlacementControls } from "../blokus/hooks/usePlacement";
import { BOARD_MARGIN, BOARD_SVG_HEIGHT, BOARD_SVG_WIDTH } from "./constants";
import { triCenter, triPoints } from "./triUtil";

interface Props {
  state: BlokusTrigonState;
  interaction: PlacementControls;
}

const cells = ROW_RANGES.flatMap(([start, end], row) =>
  Array.from({ length: end - start + 1 }, (_, i) => {
    const col = start + i;
    return { row, col, points: triPoints(row, col), border: isTrigonBorderCell(row, col) };
  }),
);

const left = BOARD_MARGIN;
const right = BOARD_SVG_WIDTH - left;
const top = BOARD_MARGIN;
const bottom = BOARD_SVG_HEIGHT - top;
const middle = BOARD_SVG_HEIGHT / 2;
const inset = (right - left) / 4;
const rim = `${left},${middle} ${left + inset},${top} ${right - inset},${top} ${right},${middle} ${right - inset},${bottom} ${left + inset},${bottom}`;

const TriangleGrid = memo(function TriangleGrid({ state, id }: { state: BlokusTrigonState; id: string }) {
  const grid = trigonBoardToGrid(state);
  const starts = state.numColors === 3 ? START_POSITIONS_3P : START_POSITIONS;
  return (
    <>
      <TileFinishes id={id} />
      <clipPath id={`${id}-playfield`}><polygon points={rim} /></clipPath>
      <polygon points={rim} fill="var(--blk-grid)" stroke="var(--blk-edge)" strokeWidth="14" />
      <polygon points={rim} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="13" />
      {cells.map(({ row, col, points, border }) => {
        if (grid[row][col]) return null;
        const restricted = state.borderRestriction && border;
        return (
          <polygon key={`${row},${col}`} points={points}
            fill={restricted ? "var(--blk-restricted)" : `url(#${id}-cell)`}
            stroke="var(--blk-grid)" strokeWidth=".8" />
        );
      })}
      {starts.slice(0, state.numColors).map(([row, col], ci) => {
        if (grid[row][col]) return null;
        const { cx, cy } = triCenter(row, col);
        return <StartMark key={ci} x={cx} y={cy} radius={3.4}
          color={BLOKUS_COLORS[ci].fill} active={ci === state.currentColorIndex} />;
      })}
      <PlacedPieces state={state} grid={grid} id={id} />
    </>
  );
});

export function BlokusTrigonMainBoard({ state, interaction }: Props) {
  const id = useId();
  return (
    <svg className="blk-main-board select-none" viewBox={`0 0 ${BOARD_SVG_WIDTH} ${BOARD_SVG_HEIGHT}`}
      strokeLinejoin="round" aria-hidden>
      <TriangleGrid state={state} id={id} />
      <GhostPiece state={state} interaction={interaction} id={id} />
    </svg>
  );
}
