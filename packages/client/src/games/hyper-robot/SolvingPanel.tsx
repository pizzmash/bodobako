import type { HyperRobotState } from "@bodobako/shared";
import { Flag } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { BidList, type TurnProps } from "./BidList";
import { coordinates, DIRECTIONS, DIRECTION_ICONS, DIRECTION_LABELS, ROBOT_COLORS, ROBOT_LABELS, ROBOT_ORDER } from "./constants";
import { ConfirmDialog } from "./GameDialog";
import type { RobotControls } from "./hooks/useRobotControls";
import { RobotBadge } from "./RobotBadge";

interface SolvingPanelProps extends TurnProps {
  controls: RobotControls;
  onGiveUp: () => void;
}

export function MoveHistory({ state }: { state: HyperRobotState }) {
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollLeft = list.current.scrollWidth;
  }, [state.steps?.length]);
  if (!state.steps?.length) return null;
  return (
    <ol ref={list} tabIndex={0} className="hr-history" aria-label="解答の手順">
      {state.steps.map(({ color, direction, from, to }, i) => {
        const Icon = DIRECTION_ICONS[direction];
        const order = state.moveCount - state.steps.length + i + 1;
        const label = `${order}手目、${ROBOT_LABELS[color]}を${coordinates(from)}から${DIRECTION_LABELS[direction]}の${coordinates(to)}へ`;
        return (
          <li key={i} aria-label={label} title={label}>
            <RobotBadge color={color} size={20} /><Icon size={15} />
          </li>
        );
      })}
    </ol>
  );
}

function Controls({ controls }: { controls: RobotControls }) {
  const { select, selected, destinations, move } = controls;
  return (
    <>
      <div className="hr-selector" role="group" aria-label="ロボットを選択">
        {ROBOT_ORDER.map((color, i) => (
          <button type="button" key={color} onClick={() => select(color)}
            style={{ color: ROBOT_COLORS[color] }} aria-pressed={selected === color}
            aria-keyshortcuts={String(i + 1)} aria-label={`${ROBOT_LABELS[color]}ロボットを選択`}
            title={`${ROBOT_LABELS[color]}ロボット（${i + 1}キー）`}>
            <RobotBadge color={color} size={26} />
            <span>{ROBOT_LABELS[color]}</span>
          </button>
        ))}
      </div>
      <div className="hr-directions" role="group" aria-label="移動方向">
        {DIRECTIONS.map((dir) => {
          const Icon = DIRECTION_ICONS[dir];
          const to = destinations[dir];
          const label = `${DIRECTION_LABELS[dir]}に移動${to ? " " + coordinates(to) : ""}`;
          return (
            <button type="button" key={dir} disabled={!to} onClick={() => move(dir)} aria-label={label}
              aria-keyshortcuts={`Arrow${dir[0].toUpperCase()}${dir.slice(1)}`}>
              <Icon size={20} strokeWidth={2.6} />{to && <span>{coordinates(to)}</span>}
            </button>
          );
        })}
      </div>
      <p className="hr-tip">光る経路か方向ボタンで移動。1〜5キーで色を選び、矢印キーでも動かせます。</p>
    </>
  );
}

export function SolvingPanel({ state, playerId, controls, getName, onGiveUp }: SolvingPanelProps) {
  const [confirm, setConfirm] = useState(false);
  const bid = state.bids[state.currentBidIndex];
  if (!bid) return null;
  const isMine = playerId === bid.playerId;
  const next = state.bids[state.currentBidIndex + 1];
  const left = bid.count - state.moveCount;

  return (
    <section className="hr-panel hr-solving">
      <div>
        <div className="hr-panel-heading">
          <h2 aria-live="polite" aria-atomic="true" className="min-w-0 truncate">
            <span className="hr-solver-id">{state.playerIds.indexOf(bid.playerId) + 1}P </span>
            {isMine ? "あなたの番！" : <><span className="truncate">{getName(bid.playerId)}</span> が解答中</>}
          </h2>
          <div className="hr-moves" data-urgent={left === 1}>
            <span>残り<span>手数</span></span> <strong>{left}</strong> / {bid.count}
          </div>
        </div>
        <div className="hr-meter" data-urgent={left === 1}>
          <div style={{ width: `${left * 100 / bid.count}%` }} />
        </div>
      </div>
      {isMine ? (
        <>
          <Controls controls={controls} />
          <button className="hr-secondary hr-give-up" onClick={() => setConfirm(true)}><Flag size={16} />ギブアップ</button>
          {confirm && (
            <ConfirmDialog title="ギブアップしますか？" action="ギブアップする" onClose={() => setConfirm(false)}
              onConfirm={() => { onGiveUp(); setConfirm(false); }}>
              ロボットを解答前の位置に戻し、
              {next ? `${getName(next.playerId)} さんに交代します。`
                : state.isRetry ? "次の目標に進みます。" : "同じ目標でもう一度、全員で手数を宣言します。"}
            </ConfirmDialog>
          )}
        </>
      ) : (
        <p className="hr-body">{next?.playerId === playerId ? "次はあなたの番です。" : "盤面で手順を見守りましょう。"}</p>
      )}
      <MoveHistory state={state} />
      <BidList state={state} getName={getName} playerId={playerId} />
    </section>
  );
}
