import type { BlokusState, BlokusTrigonState } from "@bodobako/shared";
import { computeRemainingCells, trigonComputeRemainingCells } from "@bodobako/shared";
import { ZoomIn, ZoomOut } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useRoom } from "../../context/RoomContext";
import { BOARD_SVG_HEIGHT, BOARD_SVG_WIDTH } from "../blokus-trigon/constants";
import { triCenter } from "../blokus-trigon/triUtil";
import { BlokusLogo } from "./BlokusLogo";
import { BlokusMobilePanel } from "./BlokusMobilePanel";
import { BG_GRADIENT, BLOKUS_COLORS, BOARD_PADDING, BOARD_PX, CELL_GAP, CELL_SIZE } from "./constants";
import { useBoardScale } from "./hooks/useBoardScale";
import type { PlacementControls } from "./hooks/usePlacement";
import "./compact.css";

type State = BlokusState | BlokusTrigonState;

interface Props {
  state: State;
  myColorIndices: number[];
  turnPlayerName: string;
  interaction: PlacementControls;
  desktopPanel: ReactNode;
  children: ReactNode;
}

/** プレイヤータブに移動せず、各色の担当者と残りマス数を手番順に確認できる。 */
function ColorStrip({ state }: { state: State }) {
  const { room, playerId } = useRoom();
  return (
    <div role="list" aria-label="担当色と残りマス数" className="blk-colors">
      {state.colorOwner.map((owner, ci) => {
        const id = state.playerIds[owner];
        const name = owner === -1 ? "共用" : id === playerId ? "あなた" : room?.players.find(p => p.id === id)?.name;
        const count = "numColors" in state ? trigonComputeRemainingCells(state, ci) : computeRemainingCells(state, ci);
        const { fill, label } = BLOKUS_COLORS[ci];
        const active = ci === state.currentColorIndex;
        return (
          <div
            key={ci}
            role="listitem"
            className="blk-owner"
            aria-current={active}
            data-eliminated={state.eliminated[ci] || undefined}
            style={{ "--piece-color": fill } as CSSProperties}
          >
            <span className="blk-owner-name truncate" title={name}>{name}</span>
            <span className="blk-count">
              <svg width="14" height="14" viewBox="0 0 15 15" fill={fill} aria-hidden>
                {"numColors" in state
                  ? <path d="M7.5 1 4.5 6.5h6ZM3.75 7.5.5 13.5H7Zm1.35 0L7.5 12l2.4-4.5Zm6.15 0L8 13.5h6.5Z" />
                  : <path d="M0 0h7v7H0zM0 8h7v7H0zM8 8h7v7H8z" />}
              </svg>
              {label} <b>{count}</b><span>マス</span>
              {state.eliminated[ci] && <span className="sr-only">配置終了</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function CompactField({ trigon, interaction, children, zoom }: Pick<Props, "interaction" | "children"> & { trigon: boolean; zoom: boolean }) {
  const field = useRef<HTMLDivElement>(null);
  const [ref, scale] = useBoardScale(BOARD_PX, zoom);
  const { candidates, candidateIndex, setTarget } = interaction;

  // 表示上の中心を基準にして、セルの隙間・三角形の斜辺付近のタップも拾う。
  const markers = candidates.map(({ row, col }) => {
    if (trigon) {
      const { cx, cy } = triCenter(row, col);
      return { x: cx / BOARD_SVG_WIDTH, y: cy / BOARD_SVG_HEIGHT };
    }
    const center = (n: number) => (BOARD_PADDING + (CELL_SIZE + CELL_GAP) * n + CELL_SIZE / 2) / BOARD_PX;
    return { x: center(col), y: center(row) };
  });
  // 拡大時も矢印で選んだ候補が見えるようにする。手動でのパンは妨げない。
  const focus = markers[candidateIndex] ?? markers[0];
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || !zoom) return;
    el.scrollLeft = (focus?.x ?? .5) * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = (focus?.y ?? .5) * el.scrollHeight - el.clientHeight / 2;
  }, [zoom, focus?.x, focus?.y, scale]);

  const preview = (event: MouseEvent<HTMLDivElement>) => {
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
  };

  return (
    <div className="blk-field" ref={field} data-zoom={zoom || undefined}>
      <div
        ref={ref}
        className="blk-surface transition-none"
        style={{ aspectRatio: trigon ? `${BOARD_SVG_WIDTH} / ${BOARD_SVG_HEIGHT}` : "1" }}
        onClick={markers.length ? preview : undefined}
      >
        {trigon ? children : (
          <div className="absolute origin-top-left transition-none" style={{ transform: `scale(${scale})`, width: BOARD_PX }}>
            {children}
          </div>
        )}
        {markers.length > 0 && (
          <div className="absolute inset-0 cursor-pointer" aria-hidden="true">
            {markers.map(({ x, y }, i) => (
              <span
                key={i}
                className={i === candidateIndex ? "blk-candidate blk-target" : "blk-candidate"}
                style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function BlokusTable({ state, myColorIndices, turnPlayerName, interaction, desktopPanel, children }: Props) {
  const trigon = "numColors" in state;
  const { isMyTurn, compact } = interaction;
  const [zoom, setZoom] = useState(false);
  const { fill: turnColor, label } = BLOKUS_COLORS[state.currentColorIndex];
  const turnMessage = isMyTurn ? `あなたの番です（${label}）` : `${turnPlayerName} の番です`;
  const subtitle = trigon ? "Trigon" : undefined;

  if (compact) {
    return (
      <div className="blk-compact" style={{ background: BG_GRADIENT }}>
        <div
          className="blk-layout"
          style={{ "--blk-ratio": trigon ? BOARD_SVG_WIDTH / BOARD_SVG_HEIGHT : 1 } as CSSProperties}
        >
          <div className="blk-heading">
            <BlokusLogo size="sm" subtitle={subtitle} />
            <button
              className="blk-zoom"
              aria-label={zoom ? "盤面を全体表示" : "盤面を拡大"}
              aria-pressed={zoom}
              onClick={() => setZoom(!zoom)}
            >
              {zoom ? <ZoomOut size={19} /> : <ZoomIn size={19} />}
            </button>
            <div
              role="status"
              aria-label={turnMessage}
              className="flex min-w-0 items-center gap-1 rounded-full border px-2 py-1 text-[13px] font-bold"
              style={{ background: `${turnColor}14`, borderColor: `${turnColor}55` }}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: turnColor }} />
              <span className="truncate">{isMyTurn ? "あなた" : turnPlayerName}</span>
              <span className="shrink-0">の番（{label}）</span>
            </div>
          </div>
          <ColorStrip state={state} />
          <CompactField zoom={zoom} trigon={trigon} interaction={interaction}>{children}</CompactField>
          <BlokusMobilePanel
            state={state}
            myColorIndices={myColorIndices}
            interaction={interaction}
          />
        </div>
      </div>
    );
  }

  const boardWidth = trigon ? BOARD_SVG_WIDTH : BOARD_PX;
  return (
    <div className="flex flex-col items-center min-h-screen py-3 px-2 gap-[0.65rem]" style={{ background: BG_GRADIENT }}>
      <BlokusLogo size="lg" subtitle={subtitle} />
      {!state.finished && (
        <div
          className={`text-[0.95rem] font-bold px-4 py-[0.35rem] rounded-full tracking-[0.03em] flex items-center gap-[0.4rem]${isMyTurn ? " blk-turn-banner-glow" : ""}`}
          style={{ color: turnColor, background: `${turnColor}14`, border: `1px solid ${turnColor}33` }}
        >
          {isMyTurn && <span className="text-[0.7rem] opacity-80">▶</span>}
          {turnMessage}
        </div>
      )}
      <div className="flex gap-[0.9rem] w-full max-w-[900px] justify-center items-start">
        <div className="overflow-hidden shrink-0" style={{ width: boardWidth, height: trigon ? undefined : BOARD_PX }}>
          {children}
        </div>
        <div className="flex flex-col gap-[0.7rem] shrink-0 w-[290px]">{desktopPanel}</div>
      </div>
    </div>
  );
}
