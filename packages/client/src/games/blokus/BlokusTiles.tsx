import { BOARD_MARGIN, TRI_SIDE } from "../blokus-trigon/constants";
import { BLOKUS_COLORS, BOARD_PADDING, CELL_SIZE, type TableState } from "./constants";
import type { PlacementControls } from "./hooks/usePlacement";
import { piecePath, placedPieces, placedPieceShape } from "./pieceGeometry";

/** 盤の枠と空きマスの地色をテーマに合わせる。 */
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
export function PlacedPieces({ grid, state }: { grid: number[][]; state: TableState }) {
  const trigon = "numColors" in state;
  const margin = trigon ? BOARD_MARGIN : BOARD_PADDING;
  const border = trigon ? .85 : 1.5;
  const side = trigon ? TRI_SIDE : CELL_SIZE;
  const pieces = placedPieces(grid, trigon, state.lastMove);
  return (
    <g transform={`translate(${margin} ${margin})`} strokeLinejoin="round">
      {pieces.map(piece => {
        const latest = piece === state.lastMove;
        const { path, bevels } = placedPieceShape(piece.cells, side, border, trigon ? 0 : undefined);
        return (
          <g key={piece.cells[0].toString()}>
            <path d={path} className="blk-piece" data-latest={latest || undefined}
              fill={BLOKUS_COLORS[piece.colorIndex].fill} stroke="var(--blk-grid)" strokeWidth={border} />
            {Array.from(bevels, ([shade, d]) => (
              <path key={shade} d={d} fill={shade > 0 ? "white" : "black"} fillOpacity={Math.abs(shade)} />
            ))}
            {latest && <path d={path} className={trigon ? "bkt-last-piece" : "blk-cell-last-piece"} />}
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
