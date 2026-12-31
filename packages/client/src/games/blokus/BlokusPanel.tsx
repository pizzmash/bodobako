import { PIECES, TRIGON_PIECES } from "@bodobako/shared";
import { useState } from "react";
import { BlokusPieceControls } from "./BlokusPieceControls";
import { BlokusPiecePalette } from "./BlokusPiecePalette";
import { BLOKUS_COLORS, type TableState } from "./constants";
import type { PlacementControls } from "./hooks/usePlacement";

interface Props {
  state: TableState;
  myColorIndices: number[];
  interaction: PlacementControls;
}

export function BlokusPanel({ state, myColorIndices, interaction }: Props) {
  const { compact, selectedPieceId, isMyTurn, handleSelectPiece } = interaction;
  const [color, setColor] = useState(isMyTurn ? state.currentColorIndex : myColorIndices[0]);
  const pieces = "numColors" in state ? TRIGON_PIECES : PIECES;
  const remaining = (ci: number) => pieces.filter(p => state.remainingPieces[ci] & (1 << p.id)).length;
  const canPlay = (ci: number) => isMyTurn && ci === state.currentColorIndex;

  return (
    <section className="blk-panel" aria-label="手持ちのピース">
      <BlokusPieceControls state={state} interaction={interaction} />
      {compact && selectedPieceId === null && (
        <div className="blk-rack-title">
          <h2 className="truncate">
            {canPlay(color) ? "ピースを選択" : isMyTurn ? `${BLOKUS_COLORS[state.currentColorIndex].label}の手番です` : "手持ちのピース"}
          </h2>
          {myColorIndices.map(ci => {
            const { fill, label } = BLOKUS_COLORS[ci];
            const count = remaining(ci);
            const content = <><span className="blk-swatch" style={{ background: fill }} />{label} {count}個</>;
            return myColorIndices.length === 1 ? <span key={ci} className="blk-single">{content}</span> : (
              <button type="button" key={ci} aria-label={`${label}のピース 残り${count}個`}
                aria-pressed={color === ci} onClick={() => setColor(ci)}>
                <span>{content}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="blk-racks">
        {(compact ? [color] : myColorIndices).map(ci => {
          const { fill, label } = BLOKUS_COLORS[ci];
          return (
            <div key={ci} className="blk-rack">
              {!compact && (
                <div className="blk-rack-title">
                  <h2><span className="blk-swatch" style={{ background: fill }} />{label}<span>のピース</span></h2>
                  {myColorIndices.length > 1 && canPlay(ci) && <span className="blk-turn-label">▶ 手番</span>}
                  <span className="bb-muted ml-auto tabular-nums">残り {remaining(ci)} 個</span>
                </div>
              )}
              <BlokusPiecePalette state={state} ci={ci} canPlay={canPlay(ci)} large={!compact && myColorIndices.length === 1}
                selectedId={selectedPieceId} onSelect={handleSelectPiece} />
            </div>
          );
        })}
      </div>
    </section>
  );
}
