import { BOARD_MARGIN, TRI_SIDE } from "../blokus-trigon/constants";
import { BLOKUS_COLORS, BOARD_PADDING, CELL_SIZE, type TableState } from "./constants";
import type { PlacementControls } from "./hooks/usePlacement";
import { piecePath, placedPieces } from "./pieceGeometry";

/** 左上から光が当たる盤とピース。地色だけをテーマに合わせ、色の対応は変えない。 */
export function TileFinishes({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-rim`} x2="0.25" y2="1">
        <stop stopColor="var(--blk-rim-top)" />
        <stop offset="1" stopColor="var(--blk-rim)" />
      </linearGradient>
      <linearGradient id={`${id}-cell`} x2="0.2" y2="1">
        <stop stopColor="var(--blk-cell-top)" />
        <stop offset="1" stopColor="var(--blk-cell)" />
      </linearGradient>
      {BLOKUS_COLORS.map(({ fill }, ci) => (
        <linearGradient key={ci} id={`${id}-tile-${ci}`} x2="0.35" y2="1">
          <stop stopColor={`color-mix(in srgb, ${fill} 76%, white)`} />
          <stop offset=".45" stopColor={fill} />
          <stop offset="1" stopColor={`color-mix(in srgb, ${fill} 83%, black)`} />
        </linearGradient>
      ))}
    </defs>
  );
}

/** 最初に覆うマス。手番の色だけにもう一周、目印を添える。 */
export function StartMark({ x, y, color, active, radius }: {
  x: number;
  y: number;
  color: string;
  active: boolean;
  radius: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`} className="blk-start" fill={color}>
      {active && <circle r={radius * 1.65} fill="none" stroke={color} strokeWidth={radius * .32} />}
      <circle r={radius} stroke="var(--blk-pin-edge)" strokeWidth=".6" />
    </g>
  );
}

/** 最後の手もピース本体と同じ1本のパスで強調する。 */
export function PlacedPieces({ grid, state, id }: { grid: number[][]; state: TableState; id: string }) {
  const trigon = "numColors" in state;
  const margin = trigon ? BOARD_MARGIN : BOARD_PADDING;
  const pieces = placedPieces(grid, trigon, state.lastMove);
  return (
    <g transform={`translate(${margin} ${margin})`} strokeLinejoin="round">
      {pieces.map(piece => {
        const latest = piece === state.lastMove;
        const d = trigon ? piecePath(piece.cells, TRI_SIDE, 0) : piecePath(piece.cells, CELL_SIZE);
        return (
          <g key={piece.cells[0].toString()}>
            <path d={d} className="blk-piece" data-latest={latest || undefined}
              fill={`url(#${id}-tile-${piece.colorIndex})`} stroke="var(--blk-grid)" strokeWidth={trigon ? .85 : 1.5} />
            {latest && <path d={d} className={trigon ? "bkt-last-piece" : "blk-cell-last-piece"} />}
          </g>
        );
      })}
    </g>
  );
}

export function GhostPiece({ state, interaction, id }: { state: TableState; interaction: PlacementControls; id: string }) {
  const { ghostCells, isGhostValid } = interaction;
  if (!ghostCells.length) return null;
  const trigon = "numColors" in state;
  const margin = trigon ? BOARD_MARGIN : BOARD_PADDING;
  const color = isGhostValid ? BLOKUS_COLORS[state.currentColorIndex].fill : "var(--blk-invalid)";
  return (
    <g clipPath={`url(#${id}-playfield)`}>
      <path className="blk-ghost" fill={color} stroke={color} transform={`translate(${margin} ${margin})`}
        d={trigon ? piecePath(ghostCells, TRI_SIDE, 0) : piecePath(ghostCells, CELL_SIZE)} />
    </g>
  );
}
