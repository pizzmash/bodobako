import { hellapagos, hellapagosCards } from "@bodobako/shared";
import { Crown } from "lucide-react";
import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { useRoom } from "../../context/RoomContext";
import { seatStatus } from "./context";

export default function HellapagosPlayerSlot({ playerId }: PlayerSlotProps) {
  const { gameState } = useRoom();
  if (gameState?.gameId !== "hellapagos") return null;
  const v = gameState.state;
  const b = v.board;
  const i = b.seats.findIndex((p) => p.id === playerId);
  if (i < 0) return null;
  let pendingLabel = "入力待ち";
  if (!b.interrupt) {
    if (b.phase === "vote" || b.phase === "crystal") pendingLabel = "投票待ち";
    if (b.phase === "tie") pendingLabel = "同票の裁定待ち";
    if (b.phase === "rescue") pendingLabel = "指名への返答待ち";
  }
  return (
    <div className="mt-1 text-xs text-slate-600 leading-relaxed">
      <strong className="text-teal-800">
        {i + 1}番席{" "}
        {b.leader === i && (
          <>
            <Crown className="inline" size={13} /> リーダー
          </>
        )}
      </strong>
      <div>{seatStatus(v, i)}</div>
      {v.equipment[i].map((kind, n) => (
        <div key={n} title={hellapagosCards[kind].effect} className="text-teal-800">
          {hellapagosCards[kind].name} · {hellapagosCards[kind].hint}
        </div>
      ))}
      {hellapagos.pending(b).includes(i) ? (
        <b className="text-amber-800">{pendingLabel}</b>
      ) : (
        b.ballot?.submitted.includes(i) && <b>投票済み</b>
      )}
    </div>
  );
}
