import { PIECES, TRIGON_PIECES } from "@bodobako/shared";
import { Check, ChevronLeft, ChevronRight, FlipHorizontal2, RotateCw, X } from "lucide-react";
import { Action } from "../../components/ui/Action";
import { Piece } from "./BlokusPiecePalette";
import { BLOKUS_COLORS, type TableState } from "./constants";
import type { PlacementControls } from "./hooks/usePlacement";

interface Props {
  state: TableState;
  interaction: PlacementControls;
}

function CandidateControls({ interaction }: Pick<Props, "interaction">) {
  const { candidateIndex, candidates, stepCandidate, confirm, resetOrientation } = interaction;
  const singleSelected = candidates.length === 1 && candidateIndex === 0;
  return (
    <>
      {candidates.length ? (
        <div className="blk-stepper">
          <Action kind="icon" aria-label="前の候補" disabled={singleSelected} onClick={() => stepCandidate(-1)}>
            <ChevronLeft size={20} aria-hidden />
          </Action>
          <span role="status" className="text-center text-xs leading-tight tabular-nums">
            {candidateIndex === -1
              ? <>点を選択<br />{candidates.length}か所</>
              : <>候補<br />{candidateIndex + 1} / {candidates.length}</>}
          </span>
          <Action kind="icon" aria-label="次の候補" disabled={singleSelected} onClick={() => stepCandidate(1)}>
            <ChevronRight size={20} aria-hidden />
          </Action>
        </div>
      ) : (
        <Action small kind="text" className="blk-reorient" onClick={resetOrientation}>置ける向きに変更</Action>
      )}
      <Action small className="blk-commit" disabled={candidateIndex < 0} onClick={confirm}>
        <Check size={17} aria-hidden />ここに置く
      </Action>
    </>
  );
}

export function BlokusPieceControls({ state, interaction }: Props) {
  const {
    compact, selectedPieceId, variantIndex, handleSelectPiece, handleRotate, handleFlip,
    canRotate, canFlip, isMyTurn, candidates, resetOrientation,
  } = interaction;
  const trigon = "numColors" in state;
  const ci = state.currentColorIndex;
  const { label, fill } = BLOKUS_COLORS[ci];

  if (selectedPieceId === null) {
    if (compact) return null;
    const start = trigon ? `${label}の印` : `${["左上", "右上", "右下", "左下"][ci]}の印`;
    return (
      <div className="blk-instruction">
        <h2>{isMyTurn ? "ピースを選択" : "手持ちのピース"}</h2>
        <p>{!isMyTurn ? "次の手番まで、残りの形を確認できます。" :
          state.hasPlacedFirst[ci] ? `${label}のピースと角でつなげます。` : `最初は${start}に重ねます。`}</p>
      </div>
    );
  }

  const piece = (trigon ? TRIGON_PIECES : PIECES)[selectedPieceId];
  return (
    <div className="blk-toolbar" role="group" aria-label="配置の調整">
      <div className="blk-preview" role="img" aria-label={`ピース${selectedPieceId + 1}の向き${variantIndex + 1}`}
        style={{ color: fill }}>
        <Piece trigon={trigon} id={selectedPieceId} variant={variantIndex} large={!compact} />
      </div>
      {!compact && (
        <div className="blk-orientation">
          <strong>{piece.size}マス</strong>
          <span>向き <span className="whitespace-nowrap">{variantIndex + 1} / {piece.variants.length}</span></span>
        </div>
      )}
      <Action kind="soft" small className="blk-ctrl-btn blk-rotate" onClick={handleRotate}
        disabled={!canRotate} aria-label="回転" title={trigon ? "60°回転" : "90°回転"}>
        <RotateCw size={17} aria-hidden />回転
      </Action>
      <Action kind="soft" small className="blk-ctrl-btn blk-flip" onClick={handleFlip} disabled={!canFlip}
        aria-label="反転" title="左右に反転">
        <FlipHorizontal2 size={17} aria-hidden />反転
      </Action>
      <Action kind={compact ? "text" : "icon"} small className="blk-cancel"
        onClick={() => handleSelectPiece(null)} aria-label="ピースを選び直す">
        <X size={17} aria-hidden />{compact && "選び直す"}
      </Action>
      {compact ? <CandidateControls interaction={interaction} /> : (
        candidates.length
          ? <p className="blk-help" role="status">盤面の点をクリックして配置します。</p>
          : <Action small kind="text" className="blk-reorient" onClick={resetOrientation}>置ける向きに変更</Action>
      )}
    </div>
  );
}
