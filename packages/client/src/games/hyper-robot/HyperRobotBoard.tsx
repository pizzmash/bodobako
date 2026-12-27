import type { GameMove, GamePlayerView } from "@bodobako/shared";
import { ArrowRight, Coins, Layers, Maximize2, Minimize2, Trophy, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRoom } from "../../context/RoomContext";
import type { BoardLayout } from "../registry";
import { BiddingPanel } from "./BiddingPanel";
import { ConfiguringPanel } from "./ConfiguringPanel";
import { ROBOT_LABELS, ROBOT_ORDER } from "./constants";
import { RulesButton } from "./GameDialog";
import { useDeadline } from "./hooks/useDeadline";
import { useRobotControls } from "./hooks/useRobotControls";
import { useTargetIconMap } from "./hooks/useTargetIconMap";
import { HyperRobotGrid } from "./HyperRobotGrid";
import { Results } from "./Results";
import { MoveHistory, SolvingPanel } from "./SolvingPanel";
import { Objective } from "./TargetChip";
import "./compact.css";

type HyperRobotView = GamePlayerView<"hyper-robot">;
type HyperRobotMove = GameMove<"hyper-robot">;

function RevealPanel({ state, winner, onNext, preview }: {
  state: HyperRobotView; winner: string; onNext: () => void; preview: boolean;
}) {
  const seconds = useDeadline(state.deadlineAt, state.serverNow, preview);
  return (
    <section className="hr-panel text-center">
      <div role="status">
        <Trophy size={32} className="mx-auto mb-2 text-amber-300" />
        <h2 className="truncate text-lg font-bold">{winner} が{state.moveCount}手で達成！</h2>
        <p className="mt-1 text-sm text-teal-200">チップを獲得！　合計 {state.chips[state.revealingPlayer!]} 枚</p>
      </div>
      <MoveHistory state={state} />
      <button className="hr-action" disabled={seconds === 0} onClick={onNext}>
        次のターゲットへ {seconds != null && `（${seconds}秒）`}<ArrowRight size={16} />
      </button>
    </section>
  );
}

// 通知は盤面を隠さず、次の解答者が実際と異なる配置を操作する時間も作らない。
function useRoundNotice(state: HyperRobotView, getName: (id: string) => string) {
  const previous = useRef(state);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const prev = previous.current;
    previous.current = state;
    if (state.round !== prev.round) {
      if (state.isRetry) setNotice("全員失敗。もう一度だけ挑戦できます");
      else if (state.lastSkip) setNotice({
        host: "ホストが目標をスキップしました",
        timeout: "再宣言なし。次の目標に進みました",
        "all-pass": "全員パス。次の目標に進みました",
        retry: "再挑戦終了。次の目標に進みました",
      }[state.lastSkip]);
      else setNotice("");
    } else if (prev.phase === "solving" && state.currentBidIndex > prev.currentBidIndex && state.lastFailure) {
      const { playerId, reason } = state.lastFailure;
      setNotice(`${getName(playerId)} ${reason === "move-limit" ? "は手数切れ" : "がギブアップ"}`);
    } else if (prev.phase !== state.phase) setNotice("");
  }, [state, getName]);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(""), 2600);
    return () => clearTimeout(id);
  }, [notice]);
  return notice;
}

function PlayArea({ state, playerId, active, expanded, onExpand, preview }: BoardLayout & { state: HyperRobotView; playerId: string }) {
  const { room, sendMove, gameResult, resultPlayers, errorMsg, clearError, isSessionCurrent } = useRoom();
  const connected = isSessionCurrent();
  const players = resultPlayers ?? room?.players;
  const getName = useCallback((id: string) => players?.find((p) => p.id === id)?.name ?? "プレイヤー", [players]);
  const notice = useRoundNotice(state, getName);
  const icons = useTargetIconMap(state.allTargets);
  const canPlay = active && connected && !gameResult;
  const send = (move: HyperRobotMove) => {
    if (canPlay && isSessionCurrent()) sendMove({ ...move, round: state.round } satisfies HyperRobotMove);
  };
  const isSolver = state.phase === "solving" && state.bids[state.currentBidIndex]?.playerId === playerId;
  const controls = useRobotControls(state, canPlay && isSolver, send);
  const host = state.hostPlayerId === playerId;
  const canSkip = host && state.phase === "bidding" && !state.bids.length;
  const target = state.currentTarget;
  const onTarget = target && ROBOT_ORDER.find((color) => {
    const pos = state.robots[color];
    return pos.row === target.position.row && pos.col === target.position.col;
  });
  const occupied = onTarget && state.phase !== "revealing" && (state.targetRobotLeftTarget
    ? `目標の上の${ROBOT_LABELS[onTarget]}ロボを動かしてください` : "目標から一度離れて、戻ってください");
  const hint = controls.enabled && (!controls.selected ? "動かすロボットを選んでください"
    : !Object.keys(controls.destinations).length && "動けません。別のロボットを選んでください");
  const status = !connected ? "再接続中…" : errorMsg || notice || hint || occupied;
  useEffect(() => {
    if (!errorMsg) return;
    const timer = window.setTimeout(clearError, 3000);
    return () => clearTimeout(timer);
  }, [errorMsg, clearError]);

  return (
    <main className="hr-table" aria-label="ハイパーロボット">
      {gameResult ? <Results state={state} getName={getName} connected={connected} /> : (
        <div className="hr-layout">
          <HyperRobotGrid state={state} controls={controls} icons={icons} />
          <div className="hr-console">
            <header className="hr-mission">
              <Objective target={target} Icon={target ? icons.get(target.id) : undefined} />
              <div className="hr-tools">
                <RulesButton key={state.round} onSkip={canSkip ? () => send({ type: "skip-target" }) : undefined} />
                <button type="button" className="hr-icon" aria-label={expanded ? "通常表示に戻す" : "ゲームを拡大"}
                  title={expanded ? "通常表示に戻す" : "ゲームを拡大"} onClick={() => onExpand(!expanded)}>
                  {expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
              </div>
              <div className="hr-meta" role="status">
                {status ? (
                  <span className="text-amber-200">{!connected && <WifiOff size={14} />}{status}</span>
                ) : (
                  <>
                    <span><Layers size={14} />残り目標: {state.remainingTargets.length} / {state.allTargets.length}</span>
                    {target && <span><Coins size={15} className="text-amber-300" />チップ {state.chips[playerId]} / {state.winChips}</span>}
                  </>
                )}
              </div>
            </header>
            <div className="hr-panel-area" inert={!canPlay}>
              {state.phase === "configuring" && (
                <ConfiguringPanel state={state} playerId={playerId} getName={getName}
                  onStartGame={(winChips) => send({ type: "start-game", winChips })} />
              )}
              {state.phase === "bidding" && (
                <BiddingPanel key={state.round} state={state} playerId={playerId} getName={getName} send={send} preview={preview} />
              )}
              {state.phase === "solving" && (
                <SolvingPanel key={state.currentBidIndex} state={state} playerId={playerId} getName={getName}
                  controls={controls} onGiveUp={() => send({ type: "give-up" })} />
              )}
              {state.phase === "revealing" && state.revealingPlayer && (
                <RevealPanel state={state} winner={getName(state.revealingPlayer)} preview={preview} onNext={() => send({ type: "next-target" })} />
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export function HyperRobotBoard(props: BoardLayout) {
  const { gameState, playerId, gameStartCount } = useRoom();
  if (gameState?.gameId !== "hyper-robot" || !playerId) return null;
  return <PlayArea key={gameStartCount} state={gameState.state} playerId={playerId} {...props} />;
}
