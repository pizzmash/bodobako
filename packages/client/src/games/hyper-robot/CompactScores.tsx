import type { HyperRobotState } from "@bodobako/shared";
import { clsx } from "clsx";
import { Check, Coins, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GameDialog } from "./GameDialog";
import { TARGET_COLORS } from "./constants";
import { useTargetIconMap } from "./hooks/useTargetIconMap";
import { TargetChip } from "./TargetChip";

interface Props {
  state: HyperRobotState;
  playerId: string;
  getName: (id: string) => string;
}

/** 並びは解答順。席番号は宣言を更新しても変わらない。 */
export function CompactScores({ state, playerId, getName }: Props) {
  const targetIconMap = useTargetIconMap(state.allTargets);
  const [expanded, setExpanded] = useState(false);
  const bids = new Map(state.bids.map(b => [b.playerId, b]));
  const ordered = [...bids.keys(), ...state.playerIds.filter(id => !bids.has(id))];
  const solving = state.phase === "solving";
  const configuring = state.phase === "configuring";
  const title = configuring ? "参加者" : solving ? "チップと宣言順" : "チップと宣言一覧";
  const focusSeat = ordered.length > 2 ? ordered[solving ? state.currentBidIndex : 0] : null;
  const focusRef = useRef<HTMLLIElement>(null);

  // 横スクロール中に並びが替わっても、最少宣言者・現在の解答者を見失わないようにする。
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "nearest", inline: "start" });
  }, [focusSeat, solving]);

  const seats = ordered.map((id, i) => ({
    id,
    number: state.playerIds.indexOf(id) + 1,
    name: getName(id),
    chips: state.chips[id],
    bid: bids.get(id),
    confirmed: state.confirmedBidders.includes(id),
    active: solving && i === state.currentBidIndex,
    played: solving && i < state.currentBidIndex,
  }));

  return (
    <div data-testid={configuring ? undefined : "bid-list"} className="hr-scores flex min-w-0 items-center text-xs tabular-nums">
      {!configuring && (
        <ul
          aria-label={title}
          tabIndex={seats.length > 2 ? 0 : undefined}
          className={clsx("hr-standings flex min-w-0 flex-1 overflow-x-auto", seats.length <= 2 && "hr-versus")}
        >
          {seats.map(({ id, number, name, chips, bid, confirmed, active, played }) => (
            <li
              key={id}
              ref={id === focusSeat ? focusRef : undefined}
              aria-current={active ? "step" : undefined}
              className={clsx("hr-lineup", played && "opacity-70")}
            >
              <span className="hr-number">{number}P</span>
              <span className="truncate font-semibold" title={name}>{id === playerId ? "あなた" : name}</span>
              {!bid && confirmed && <span className="text-teal-200">パス</span>}
              {bid && (
                <span className="hr-score-bid inline-flex items-center gap-0.5">
                  <strong>{bid.count}手</strong>
                  {confirmed && <Check size={14} color="#6ee7b7" aria-label="確定済み" />}
                </span>
              )}
              <span className="hr-chips" aria-label={`チップ ${chips} / ${state.winChips} 枚`}>
                <Coins size={12} aria-hidden />
                <b>{chips}</b>/{state.winChips}
                <span className="hr-score-meter" aria-hidden>
                  {Array.from({ length: state.winChips }, (_, i) => (
                    <span key={i} className={i < chips ? "hr-won" : undefined} />
                  ))}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {(configuring || seats.length > 2) && (
        <button
          aria-label={`全員の情報を開く（${seats.length}人）`}
          onClick={() => setExpanded(true)}
          className="hr-all-seats flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 font-semibold text-slate-100"
        >
          <Users size={16} />{seats.length}{configuring && "人"}
        </button>
      )}
      {expanded && (
        <GameDialog title={title} onClose={() => setExpanded(false)}>
          <div className="hr-scoreboard overflow-y-auto overscroll-contain text-xs tabular-nums text-slate-100">
            <div className="hr-score-row sticky top-0 bg-[#284763] font-semibold text-slate-100">
              <span className="col-span-2">プレイヤー</span>
              {!configuring && <><span>チップ</span><span>宣言</span></>}
            </div>
            <ol>
              {seats.map(({ id, number, name, chips, bid, confirmed, active, played }) => (
                <li key={id} aria-current={active ? "step" : undefined} className="hr-score-row">
                  <span className="hr-number">{number}P</span>
                  <span className={clsx("break-all text-sm font-medium", configuring && "col-span-3")}>
                    {name}{id === playerId && <small className="ml-1 text-indigo-200">自分</small>}
                    {confirmed && <span className="block text-xs text-emerald-300">{bid ? "確定済み" : "パス"}</span>}
                    {active && <span className="block text-xs text-cyan-200">解答中</span>}
                    {played && <span className="block text-xs text-slate-400">解答済み</span>}
                  </span>
                  {!configuring && (
                    <>
                      <span className="text-amber-200"><b className="text-base">{chips}</b> / {state.winChips}</span>
                      <span className="font-semibold">{bid ? `${bid.count}手` : "—"}</span>
                    </>
                  )}
                  {state.wonTargets[id]?.length > 0 && (
                    <div className="col-span-3 col-start-2 mt-1 flex flex-wrap gap-1">
                      {state.wonTargets[id].map((targetId, index) => {
                        const target = state.allTargets.find(t => t.id === targetId);
                        const Icon = targetIconMap.get(targetId);
                        return Icon && target && <TargetChip key={index} Icon={Icon} color={TARGET_COLORS[target.color]} />;
                      })}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </GameDialog>
      )}
    </div>
  );
}

export function FinalChipCounts({ state, playerId, getName }: Pick<Props, "state" | "playerId" | "getName">) {
  return (
    <section aria-label="獲得チップ" className="border-y border-indigo-400/60 bg-indigo-950/95 px-3 py-1.5 text-sm text-white">
      <h2 className="flex items-center justify-center gap-1 text-xs font-bold text-amber-300">
        <Coins size={14} aria-hidden />獲得チップ
      </h2>
      <ul className="divide-y divide-indigo-300/25 tabular-nums">
        {[...state.playerIds].sort((a, b) => state.chips[b] - state.chips[a]).map((id) => (
          <li key={id} className={clsx("flex items-center gap-2", state.playerIds.length > 6 ? "h-5" : "h-8")}>
            <span className="hr-number w-8 shrink-0">{state.playerIds.indexOf(id) + 1}P</span>
            <span className="truncate">{id === playerId ? "あなた" : getName(id)}</span>
            <strong className="ml-auto shrink-0 text-amber-200">{state.chips[id]}枚</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
