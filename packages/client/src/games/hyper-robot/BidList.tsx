import type { HyperRobotView } from "@bodobako/shared";
import { Check, ChevronRight, Flag, ListOrdered } from "lucide-react";
import { useCompactGame } from "../../hooks/useCompactGame";
import { CompactScores } from "./CompactScores";
import { useLayoutEffect, useRef } from "react";

export interface TurnProps {
  state: HyperRobotView;
  playerId: string;
  getName: (id: string) => string;
}

/** 宣言はサーバーが手数 → チップ数 → 受付順で整列済み。未宣言者はその後ろに表示。 */
export function BidList(props: TurnProps) {
  return useCompactGame(740) ? <CompactScores {...props} /> : <BidTable {...props} />;
}

function BidTable({ state, playerId, getName }: TurnProps) {
  const bidding = state.phase === "bidding";
  const bids = new Map(state.bids.map((bid) => [bid.playerId, bid]));
  const others = bidding ? state.playerIds.filter((id) => !bids.has(id)) : [];
  const entries = [...bids.keys(), ...others];
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const row = list.current;
    if (!row || bidding) return;
    const active = row.querySelector<HTMLElement>('[aria-current="step"]');
    if (!active) return;
    const item = active.getBoundingClientRect();
    const listRect = row.getBoundingClientRect();
    if (row.scrollWidth > row.clientWidth) row.scrollLeft += item.left - listRect.left;
    if (item.top < listRect.top) row.scrollTop += item.top - listRect.top;
    else if (item.bottom > listRect.bottom) row.scrollTop += item.bottom - listRect.bottom;
  }, [bidding, state.currentBidIndex]);

  return (
    <section className="hr-order" data-testid="bid-list" aria-label={bidding ? "宣言一覧" : "宣言順"}>
      <div className="hr-order-heading">
        <h3><ListOrdered size={16} /> {bidding ? "宣言一覧" : "宣言順"}</h3>
        {bidding && <span>確定・パス {state.confirmedBidders.length} / {entries.length}</span>}
      </div>
      <ol ref={list} tabIndex={0} aria-label={bidding ? "宣言状況" : "解答の順番"}>
        {entries.map((id, i) => {
          const bid = bids.get(id);
          const ready = state.confirmedBidders.includes(id);
          const active = !bidding && i === state.currentBidIndex;
          return (
            <li key={id} data-active={active} data-past={!bidding && i < state.currentBidIndex}
              aria-current={active ? "step" : undefined}>
              {active ? <ChevronRight size={16} aria-label="解答中" />
                : bid ? <span className="hr-rank">{i + 1}</span> : null}
              <span className="truncate" title={getName(id)}>{id === playerId ? "あなた" : getName(id)}</span>
              <strong>
                {ready && (bid ? <Check size={15} aria-label="確定" /> : <Flag size={12} />)}
                {bid ? `${bid.count}手` : ready ? "パス" : "考え中"}
              </strong>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
