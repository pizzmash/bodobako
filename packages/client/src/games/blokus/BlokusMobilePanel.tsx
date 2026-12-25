import type { BlokusState, BlokusTrigonState } from "@bodobako/shared";
import { getValidPlacements, PIECES, TRIGON_PIECES, trigonGetValidPlacements } from "@bodobako/shared";
import { Check, ChevronLeft, ChevronRight, FlipHorizontal2, RotateCw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { TriPieceThumbnail } from "../blokus-trigon/TriPieceThumbnail";
import { BLOKUS_COLORS } from "./constants";
import type { PlacementControls } from "./hooks/usePlacement";
import { PieceThumbnail } from "./PieceThumbnail";

interface Props {
  state: BlokusState | BlokusTrigonState;
  myColorIndices: number[];
  interaction: PlacementControls;
}

function Piece({ trigon, id, color, variant = 0 }: { trigon: boolean; id: number; color: string; variant?: number }) {
  return trigon
    ? <TriPieceThumbnail variant={TRIGON_PIECES[id].variants[variant]} color={color} triSide={10} />
    : <PieceThumbnail variant={PIECES[id].variants[variant]} color={color} cellSize={7} />;
}

function PlacementToolbar({ state, interaction }: Pick<Props, "state" | "interaction">) {
  const {
    selectedPieceId, variantIndex, candidateIndex, candidates, handleSelectPiece, handleRotate, handleFlip,
    canRotate, canFlip, stepCandidate, confirm, resetOrientation,
  } = interaction;
  if (selectedPieceId === null) return null;
  const singleSelected = candidates.length === 1 && candidateIndex === 0;
  const trigon = "numColors" in state;
  return (
    <div className="blk-toolbar" role="group" aria-label="配置の調整">
      <div className="blk-preview" role="img" aria-label={`ピース${selectedPieceId + 1}の向き${variantIndex + 1}`}>
        <Piece trigon={trigon} id={selectedPieceId} variant={variantIndex} color={BLOKUS_COLORS[state.currentColorIndex].fill} />
      </div>
      <button className="blk-rotate" onClick={handleRotate} disabled={!canRotate} title={trigon ? "60°回転" : "90°回転"}>
        <RotateCw size={18} aria-hidden="true" />回転
      </button>
      <button className="blk-flip" onClick={handleFlip} disabled={!canFlip}>
        <FlipHorizontal2 size={18} aria-hidden="true" />反転
      </button>
      <button className="blk-cancel" onClick={() => handleSelectPiece(null)} aria-label="ピースを選び直す">
        <X size={16} aria-hidden="true" />選び直す
      </button>
      {candidates.length ? (
        <div className="blk-stepper">
          <button aria-label="前の候補" disabled={singleSelected} onClick={() => stepCandidate(-1)}>
            <ChevronLeft size={20} />
          </button>
          <span role="status" className="text-center text-xs leading-tight">
            {candidateIndex === -1 ? (
              <>点を選択<br />{candidates.length}か所</>
            ) : (
              <>候補<br />{candidateIndex + 1} / {candidates.length}</>
            )}
          </span>
          <button aria-label="次の候補" disabled={singleSelected} onClick={() => stepCandidate(1)}>
            <ChevronRight size={20} />
          </button>
        </div>
      ) : (
        <button className="blk-reorient" onClick={resetOrientation}>置ける向きに変更</button>
      )}
      <button className="blk-commit" disabled={candidateIndex < 0} onClick={confirm}>
        <Check size={18} aria-hidden="true" />ここに置く
      </button>
    </div>
  );
}

export function BlokusMobilePanel({ state, myColorIndices, interaction }: Props) {
  const { selectedPieceId, isMyTurn, handleSelectPiece } = interaction;
  const [ci, setColor] = useState(isMyTurn ? state.currentColorIndex : myColorIndices[0]);
  const trigon = "numColors" in state;
  const pieces = trigon ? TRIGON_PIECES : PIECES;
  const color = BLOKUS_COLORS[ci];
  const canPlay = isMyTurn && ci === state.currentColorIndex;
  const unplaceable = useMemo(() => {
    const unavailable = new Set<number>();
    for (const { id } of pieces) {
      if (!(state.remainingPieces[ci] & (1 << id))) continue;
      const placements = "numColors" in state ? trigonGetValidPlacements(state, ci, id) : getValidPlacements(state, ci, id);
      if (!placements.length) unavailable.add(id);
    }
    return unavailable;
  }, [state, ci, pieces]);

  return (
    <div className="blk-panel">
      <PlacementToolbar state={state} interaction={interaction} />
      <div className="blk-rack">
        <div className="blk-rack-title">
          <span className="truncate text-[13px] font-bold">
            {canPlay ? "ピースを選択" : isMyTurn ? `${BLOKUS_COLORS[state.currentColorIndex].label}の手番です` : "手持ちピース"}
          </span>
          {myColorIndices.map(index => {
            const remaining = pieces.filter(p => state.remainingPieces[index] & (1 << p.id)).length;
            const { fill, label } = BLOKUS_COLORS[index];
            return (
              <button
                key={index}
                aria-label={`${label}のピース 残り${remaining}個`}
                aria-pressed={ci === index}
                disabled={myColorIndices.length === 1}
                onClick={() => setColor(index)}
              >
                <span style={{ borderColor: ci === index ? fill : "transparent" }}>
                  <span className="size-2.5 rounded-[3px]" style={{ background: fill }} />
                  {label} {remaining}個
                </span>
              </button>
            );
          })}
        </div>
        <div key={ci} className="blk-grid" role="group" aria-label={`${color.label}のピース一覧`}>
          {pieces.map(({ id, size }) => {
            const used = !(state.remainingPieces[ci] & (1 << id));
            const blocked = unplaceable.has(id);
            const selected = canPlay && selectedPieceId === id;
            return (
              <button
                key={id}
                className={`blk-palette-item${selected ? " blk-palette-selected" : ""}`}
                aria-label={`${color.label}のピース${id + 1}・${size}マス${used ? "・使用済み" : blocked ? "・配置不可" : ""}`}
                aria-pressed={selected}
                disabled={!canPlay || used || blocked}
                onClick={() => handleSelectPiece(id)}
                style={{
                  borderColor: selected ? color.fill : undefined,
                  background: selected ? `${color.fill}19` : undefined,
                  opacity: used ? 0.32 : undefined,
                }}
              >
                <Piece trigon={trigon} id={id} color={used || blocked ? "#94a3b8" : color.fill} />
                {blocked && <X size={19} aria-hidden="true" className="absolute text-red-600" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
