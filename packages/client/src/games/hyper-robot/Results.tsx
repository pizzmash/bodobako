import type { HyperRobotState } from "@bodobako/shared";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { useState } from "react";
import { GameResultOverlay } from "../../components/GameResultOverlay";
import { FinalChipCounts } from "./CompactScores";
import { useRoom } from "../../context/RoomContext";
import { coordinates, DIRECTION_LABELS, ROBOT_LABELS } from "./constants";
import { useTargetIconMap } from "./hooks/useTargetIconMap";
import { HyperRobotGrid } from "./HyperRobotGrid";
import { RobotBadge } from "./RobotBadge";
import { Objective } from "./TargetChip";

export function Results({ state, getName, connected }: {
  state: HyperRobotState; getName: (id: string) => string; connected: boolean;
}) {
  const { playerId, gameResult, room } = useRoom();
  const [review, setReview] = useState(false);
  if (!gameResult || !room || !playerId) return null;
  // 多人数の途中終了では、残った人の参加順をチップ順位として表示しない。
  const interrupted = gameResult.forfeitedBy && state.playerIds.length > 2;
  const winner = interrupted ? undefined : gameResult.ranking?.[0];
  const unavailable = !connected ? "再接続中…"
    : room.players.length < 2 ? "参加者が1人のため、このルームでは再戦できません。"
    : undefined;
  const canReview = !!winner && !gameResult.forfeitedBy && state.steps?.length === state.moveCount && state.moveCount > 0;
  if (review && canReview) {
    return <SolutionReview state={state} winner={getName(winner)} onBack={() => setReview(false)} />;
  }
  const heading = gameResult.forfeitedBy && (
    <h2 className="break-all text-base font-bold">
      退出による対戦終了
      <span className="block text-sm text-slate-700">{gameResult.forfeitedBy.name} さんが退出しました</span>
      {winner && (winner === playerId ? "あなたの勝ちです！" : `${getName(winner)} の勝ちです`)}
    </h2>
  );
  return (
    <div className="hr-results">
      <GameResultOverlay heading={heading} rematchUnavailableReason={unavailable}>
        <div className="min-w-0">
          <FinalChipCounts state={state} playerId={playerId} getName={getName} />
          {canReview && (
            <button type="button" className="hr-secondary mt-1 w-full" onClick={() => setReview(true)}>
              <History size={17} />最後の解答を見る（{state.moveCount}手）
            </button>
          )}
        </div>
      </GameResultOverlay>
    </div>
  );
}

/** 最終解答だけを手元で再現。サーバーへの手の送信や再戦希望には影響しない。 */
function SolutionReview({ state, winner, onBack }: { state: HyperRobotState; winner: string; onBack: () => void }) {
  const [index, setIndex] = useState(state.steps.length);
  const icons = useTargetIconMap(state.allTargets);
  const steps = state.steps.slice(0, index);
  const robots = { ...state.robotsSnapshot };
  for (const step of steps) robots[step.color] = step.to;
  const step = steps.at(-1);
  const move = step
    ? `${ROBOT_LABELS[step.color]}を${DIRECTION_LABELS[step.direction]}へ　${coordinates(step.from)} → ${coordinates(step.to)}`
    : "解答開始時の配置";
  const goal = state.currentTarget;
  return (
    <div className="hr-layout">
      <HyperRobotGrid state={{ ...state, robots, steps }} icons={icons} />
      <div className="hr-console">
        <header className="hr-mission">
          <Objective target={goal} Icon={goal ? icons.get(goal.id) : undefined} />
          <div className="hr-meta"><span className="truncate">{winner} の解答</span></div>
        </header>
        <div className="hr-panel-area">
          <section className="hr-panel hr-review" aria-label="最後の解答">
            <div className="hr-panel-heading" role="status">
              <strong className="flex items-center gap-1 text-sm text-slate-100">
                {step && <RobotBadge color={step.color} size={23} />}{move}
              </strong>
              <span className="text-sm">{index} / {state.steps.length} 手</span>
            </div>
            <div className="flex items-center gap-2">
              <button className="hr-icon" disabled={!index} onClick={() => setIndex(index - 1)} aria-label="1手戻る">
                <ChevronLeft size={20} />
              </button>
              <input type="range" className="min-w-0 flex-1 cursor-pointer accent-teal-300 h-10" min={0}
                max={state.steps.length} value={index} onChange={(e) => setIndex(Number(e.currentTarget.value))}
                aria-label="手順を選ぶ" aria-valuetext={`${index}手目、${move}`} />
              <button className="hr-icon" disabled={index === state.steps.length} onClick={() => setIndex(index + 1)} aria-label="1手進む">
                <ChevronRight size={20} />
              </button>
            </div>
            <button className="hr-action" onClick={onBack}>結果に戻る</button>
          </section>
        </div>
      </div>
    </div>
  );
}
