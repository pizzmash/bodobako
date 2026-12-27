import type { TargetMark } from "@bodobako/shared";
import { Check, Flag } from "lucide-react";
import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { useRoom } from "../../context/RoomContext";
import { TARGET_COLORS } from "./constants";
import { useTargetIconMap } from "./hooks/useTargetIconMap";
import { TargetChip } from "./TargetChip";

const EMPTY: TargetMark[] = [];

export function HyperRobotPlayerSlot({ playerId }: PlayerSlotProps) {
  const { gameState, gameResult } = useRoom();
  const s = gameState?.gameId === "hyper-robot" ? gameState.state : null;
  const iconMap = useTargetIconMap(s?.allTargets ?? EMPTY);
  if (!s) return null;

  const bid = s.bids.find((b) => b.playerId === playerId);
  const confirmed = s.confirmedBidders.includes(playerId);
  const solving = !gameResult && s.phase === "solving" && s.bids[s.currentBidIndex]?.playerId === playerId;
  if (!gameResult && s.phase === "configuring") {
    return <span className="text-xs text-slate-600">{s.hostPlayerId === playerId ? "ホスト・設定中" : "待機中"}</span>;
  }

  return (
    <div className="text-xs font-bold text-slate-700">
      <div className="flex items-center justify-between gap-2">
        <span className="tabular-nums">チップ {s.chips[playerId]} / {s.winChips}</span>
        {!gameResult && s.phase === "bidding" && (
          <span className="flex items-center gap-1">
            {confirmed && (bid ? <Check size={14} aria-label="確定" /> : <Flag size={13} aria-hidden="true" />)}
            {bid ? `${bid.count}手` : confirmed ? "パス" : "考え中"}
          </span>
        )}
        {solving && <span className="rounded-md bg-indigo-100 px-2 py-1 text-indigo-800">解答中</span>}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1" aria-hidden="true">
        {Array.from({ length: s.winChips }, (_, i) => {
          const target = s.allTargets.find((t) => t.id === s.wonTargets[playerId]?.[i]);
          const Icon = target && iconMap.get(target.id);
          return Icon && target
            ? <TargetChip key={i} Icon={Icon} color={TARGET_COLORS[target.color]} />
            : <span key={i} className="h-[18px] w-[18px] rounded-full border border-slate-300 bg-slate-200/60" />;
        })}
      </div>
    </div>
  );
}
