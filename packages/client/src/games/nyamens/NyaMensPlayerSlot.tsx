import type { NyaMensPlayerView } from "@bodobako/shared";
import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { Sword, Wrench } from "lucide-react";
import { useRoom } from "../../context/RoomContext";
import { NYAMENS_ACCENT as ACCENT } from "../../styles/tokens";

export function NyaMensPlayerSlot({ playerId: slotPlayerId, isMe }: PlayerSlotProps) {
  const { gameState } = useRoom();
  const state = (gameState?.gameId === "nyamens" ? gameState.state : null) as NyaMensPlayerView | null;
  if (!state) return null;

  const playerIndex = state.playerOrder.indexOf(slotPlayerId);
  const isDuty = playerIndex === state.repairDutyIndex;
  const isKnownAssassin =
    state.assassinIds.includes(slotPlayerId) ||
    (isMe && state.myRole === "assassin");
  const handCount = isMe ? state.myHand.length : (state.otherHandCounts[slotPlayerId] ?? 0);
  const isReady = state.readyPlayers.includes(slotPlayerId);

  // role-reveal フェーズ: 準備完了かどうかを表示
  if (state.phase === "role-reveal") {
    return (
      <div className={`text-xs mt-1 ${isReady ? "text-green-500" : "text-slate-400"}`}>
        {isReady ? "準備完了" : "確認中..."}
      </div>
    );
  }

  // 終了フェーズ: 役職を表示（revealedRoles があれば）
  if (state.phase === "finished") {
    const role = state.revealedRoles?.[slotPlayerId];
    if (role) {
      const isAssassin = role === "assassin";
      return (
        <div
          className={`text-xs mt-1 ${isAssassin ? "text-red-500" : ""}`}
          style={isAssassin ? undefined : { color: ACCENT }}
        >
          {isAssassin ? "アサシン" : "ニャーメンズ"}
        </div>
      );
    }
    return null;
  }

  return (
    <div className="flex items-center gap-2 mt-1">
      {/* 手札枚数 */}
      <span className="text-xs text-slate-400">
        <span className="text-slate-900 font-bold">{handCount}</span> 枚
      </span>
      {/* 修理当番（パルスアニメーション付き） */}
      {isDuty && (
        <span className="text-xs font-bold inline-flex items-center gap-0.5" style={{ color: ACCENT }}>
          <Wrench size={12} /> 当番
        </span>
      )}
      {/* 自分と、自分に公開された仲間の印 */}
      {isKnownAssassin && (
        <span role="img" aria-label="アサシンの印" className="nya-role-mark text-xs text-red-500 inline-flex items-center">
          <Sword size={12} />
        </span>
      )}
    </div>
  );
}
