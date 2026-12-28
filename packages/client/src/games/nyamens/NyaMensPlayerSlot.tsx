import type { NyaMensPlayerView } from "@bodobako/shared";
import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { Sword, Wrench } from "lucide-react";
import { useRoom } from "../../context/RoomContext";
import { playerLabelColor } from "../../lib/color";
import { NYAMENS_ACCENT as ACCENT } from "../../styles/tokens";

const dutyColor = playerLabelColor(ACCENT);
const assassinColor = playerLabelColor("#ef4444");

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
      <div className="text-xs mt-1 bb-seat-unit" style={isReady ? { color: playerLabelColor("#22c55e") } : undefined}>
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
        <div className="text-xs mt-1" style={{ color: isAssassin ? assassinColor : dutyColor }}>
          {isAssassin ? "アサシン" : "ニャーメンズ"}
        </div>
      );
    }
    return null;
  }

  return (
    <div className="flex items-center gap-2 mt-1">
      {/* 手札枚数 */}
      <span className="text-xs bb-seat-unit">
        <span className="bb-seat-value font-bold">{handCount}</span> 枚
      </span>
      {/* 修理当番（パルスアニメーション付き） */}
      {isDuty && (
        <span className="text-xs font-bold inline-flex items-center gap-0.5" style={{ color: dutyColor }}>
          <Wrench size={12} /> 当番
        </span>
      )}
      {/* 自分と、自分に公開された仲間の印 */}
      {isKnownAssassin && (
        <span role="img" aria-label="アサシンの印" className="nya-role-mark text-xs inline-flex items-center" style={{ color: assassinColor }}>
          <Sword size={12} />
        </span>
      )}
    </div>
  );
}
