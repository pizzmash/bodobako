import { BLOKUS_BOARD_SIZE } from "@bodobako/shared";
import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { BOARD_SVG_HEIGHT, BOARD_SVG_WIDTH } from "../blokus-trigon/constants";
import { svgToCell, triCenter } from "../blokus-trigon/triUtil";
import { BOARD_PADDING, BOARD_PX, CELL_SIZE } from "./constants";
import type { PlacementControls } from "./hooks/usePlacement";

interface Props {
  trigon: boolean;
  interaction: PlacementControls;
  zoom: boolean;
  children: ReactNode;
}

function squareAt(x: number, y: number) {
  const row = Math.floor((y - BOARD_PADDING) / CELL_SIZE);
  const col = Math.floor((x - BOARD_PADDING) / CELL_SIZE);
  return row < 0 || row >= BLOKUS_BOARD_SIZE || col < 0 || col >= BLOKUS_BOARD_SIZE ? null : { row, col };
}

export function BlokusField({ trigon, interaction, zoom, children }: Props) {
  const field = useRef<HTMLDivElement>(null);
  const { compact, candidates, candidateIndex, setTarget, handleCellHover, handleBoardClick, handleBoardLeave } = interaction;
  const width = trigon ? BOARD_SVG_WIDTH : BOARD_PX;
  const height = trigon ? BOARD_SVG_HEIGHT : BOARD_PX;
  const markers = candidates.map(({ row, col }) => {
    const { cx, cy } = trigon ? triCenter(row, col) : {
      cx: BOARD_PADDING + (col + .5) * CELL_SIZE,
      cy: BOARD_PADDING + (row + .5) * CELL_SIZE,
    };
    return { row, col, x: cx / width, y: cy / height };
  });

  // 拡大時は選んだ点を中央へ。向きの変更後も候補は見える位置に保ち、手動のパンは妨げない。
  const focus = markers[candidateIndex] ?? markers[0];
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || !zoom) return;
    const center = () => {
      el.scrollLeft = (focus?.x ?? .5) * el.scrollWidth - el.clientWidth / 2;
      el.scrollTop = (focus?.y ?? .5) * el.scrollHeight - el.clientHeight / 2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(el);
    return () => observer.disconnect();
  }, [zoom, focus?.x, focus?.y]);

  function cellAt(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * width;
    const y = (event.clientY - rect.top) / rect.height * height;
    return trigon ? svgToCell(x, y) : squareAt(x, y);
  }

  function hover(event: MouseEvent<HTMLDivElement>) {
    const cell = cellAt(event);
    if (cell) handleCellHover(cell.row, cell.col);
    else handleBoardLeave();
  }

  function click(event: MouseEvent<HTMLDivElement>) {
    if (!compact) {
      const cell = cellAt(event);
      if (cell) handleBoardClick(cell.row, cell.col);
      return;
    }
    // 小さいマスの隙間・三角形の斜辺をタップした場合も、最寄りの候補を仮置きする。
    const rect = event.currentTarget.getBoundingClientRect();
    let distance = 26;
    let nearest = -1;
    markers.forEach(({ x, y }, i) => {
      const d = Math.hypot(rect.left + x * rect.width - event.clientX, rect.top + y * rect.height - event.clientY);
      if (d < distance) {
        distance = d;
        nearest = i;
      }
    });
    setTarget(candidates[nearest] ?? null);
  }

  return (
    <div className="blk-field" ref={field} data-zoom={zoom || undefined}>
      <div
        className="blk-surface"
        role="group"
        aria-label={trigon ? "トライゴンの盤面" : "20×20の盤面"}
        onMouseMove={!compact && interaction.selectedPieceId !== null ? hover : undefined}
        onMouseLeave={handleBoardLeave}
        onClick={markers.length ? click : undefined}
      >
        {children}
        {markers.map(({ x, y, row, col }, i) => {
          const style = { left: `${x * 100}%`, top: `${y * 100}%` };
          const key = `${row},${col}`;
          if (compact) {
            return <span key={key} aria-hidden className={i === candidateIndex ? "blk-candidate blk-target" : "blk-candidate"} style={style} />;
          }
          return (
            <button
              key={key}
              type="button"
              className="blk-candidate blk-cell-valid"
              style={style}
              aria-label={`配置候補 ${row + 1}行${col + 1}列に置く`}
              onFocus={() => handleCellHover(row, col)}
              onBlur={handleBoardLeave}
              onClick={event => {
                event.stopPropagation();
                handleBoardClick(row, col);
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
