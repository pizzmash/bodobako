import type { PieceVariant, TrigonPieceVariant } from "@bodobako/shared";
import { memo } from "react";
import { piecePath } from "./pieceGeometry";

interface Props {
  variant: PieceVariant | TrigonPieceVariant;
  color: string;
  side?: number;
}

export const BlokusPieceThumbnail = memo(function BlokusPieceThumbnail({ variant, color, side = 7 }: Props) {
  const parity = "baseParity" in variant ? variant.baseParity : undefined;
  const rows = variant.cells.map(([r]) => r);
  const cols = variant.cells.map(([, c]) => c);
  const dx = parity === undefined ? side : side / 2;
  const dy = parity === undefined ? side : side * Math.sqrt(3) / 2;
  const width = (Math.max(...cols) - Math.min(...cols)) * dx + side;
  const height = (Math.max(...rows) - Math.min(...rows) + 1) * dy;
  const x = Math.min(...cols) * dx;
  const y = Math.min(...rows) * dy;

  return (
    <svg width={width} height={height} viewBox={`${x} ${y} ${width} ${height}`} className="shrink-0" aria-hidden>
      <path d={piecePath(variant.cells, side, parity)} fill={color} />
    </svg>
  );
});
