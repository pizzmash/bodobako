import { canNyaMensSwap } from "@bodobako/shared";
import { ArrowLeftRight } from "lucide-react";
import { useState } from "react";
import { CardRow } from "./CardButton";
import type { Lane, TableProps } from "./nyaUtils";
import { EventBadge } from "./WorkshopArt";

export function TuningView({ state, onMove, lane }: TableProps & { lane: Lane | null }) {
  const [replacement, setReplacement] = useState<number | null>(null);
  const original = lane && state.track[lane].at(-1);
  const previous = lane && state.track[lane].at(-2);
  return (
    <>
      <div className="nya-task">
        <EventBadge event="tuning" />
        <div>
          <h3>チューニング</h3>
          <p>{lane ? original + "と交換する手札を選択" : "修理台で交換する列を選択"}</p>
        </div>
      </div>
      <CardRow cards={state.myHand} selected={replacement ? [replacement] : []}
        enabled={card => !lane || canNyaMensSwap(state.track, lane, card)}
        onPick={lane ? card => setReplacement(card === replacement ? null : card) : undefined} />
      <div className="nya-controls">
        <p>{replacement ? original + " と " + replacement : previous ?
          previous + (lane === "up" ? "より大きい数" : "より小さい数") : "列の一番上と交換"}</p>
        <button className="nya-primary" disabled={!lane || !replacement}
          onClick={() => lane && replacement && onMove({ type: "tuning-swap", trackChoice: lane, replacementCard: replacement })}>
          <ArrowLeftRight size={18} />交換する
        </button>
      </div>
    </>
  );
}
