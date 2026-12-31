import { PIECES, TRIGON_PIECES, getValidPlacements, trigonGetValidPlacements } from "@bodobako/shared";
import { X } from "lucide-react";
import { memo, useMemo, type CSSProperties } from "react";
import { BlokusPieceThumbnail } from "./BlokusPieceThumbnail";
import { BLOKUS_COLORS, type TableState } from "./constants";

export function Piece({ trigon, id, variant = 0, large = false }: {
  trigon: boolean;
  id: number;
  variant?: number;
  large?: boolean;
}) {
  return trigon
    ? <BlokusPieceThumbnail variant={TRIGON_PIECES[id].variants[variant]} color="currentColor" side={large ? 17 : 11} />
    : <BlokusPieceThumbnail variant={PIECES[id].variants[variant]} color="currentColor" side={large ? 12 : 9} />;
}

interface Props {
  state: TableState;
  ci: number;
  canPlay: boolean;
  large: boolean;
  selectedId: number | null;
  onSelect: (id: number) => void;
}

/** 盤面が変わるまで、ホバーや向き変更では合法手を計算し直さない。 */
export const BlokusPiecePalette = memo(function BlokusPiecePalette({ state, ci, canPlay, large, selectedId, onSelect }: Props) {
  const trigon = "numColors" in state;
  const pieces = trigon ? TRIGON_PIECES : PIECES;
  const color = BLOKUS_COLORS[ci];
  const items = useMemo(() => pieces.map(({ id, size }) => {
    const used = !(state.remainingPieces[ci] & (1 << id));
    const blocked = !used && !(trigon
      ? trigonGetValidPlacements(state, ci, id)
      : getValidPlacements(state, ci, id)).length;
    return { id, size, used, blocked };
  }), [state, ci, pieces, trigon]);

  return (
    <div className="blk-grid" role="group" data-trigon={trigon || undefined} aria-label={`${color.label}のピース一覧`}
      style={{ "--piece-color": color.fill } as CSSProperties}>
      {items.map(({ id, size, used, blocked }) => {
        const selected = canPlay && selectedId === id;
        const status = used ? "使用済み" : blocked ? "配置不可" : "";
        return (
          <button
            key={id}
            type="button"
            className={`blk-palette-item${selected ? " blk-palette-selected" : ""}`}
            aria-label={`${color.label}のピース${id + 1}・${size}マス${status && `・${status}`}`}
            aria-pressed={selected}
            disabled={!canPlay || used || blocked}
            title={status || `${size}マス`}
            data-used={used || undefined}
            data-blocked={blocked || undefined}
            onClick={() => onSelect(id)}
          >
            <Piece trigon={trigon} id={id} large={large} />
            {blocked && <X size={20} aria-hidden className="blk-blocked" />}
          </button>
        );
      })}
    </div>
  );
});
