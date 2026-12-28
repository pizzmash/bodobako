import type { CiaoCiaoStateView } from "@bodobako/shared";
import { Star } from "lucide-react";
import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { useRoom } from "../../context/RoomContext";
import { useResolvedPlayerColors } from "../../hooks/useResolvedPlayerColors";
import { playerLabelColor } from "../../lib/color";
import { CC, CIAO_PLAYER_COLORS } from "./constants";
import { Meeple } from "./Meeple";

export function CiaoCiaoPlayerSlot({ playerId }: PlayerSlotProps) {
  const { gameState, room } = useRoom();
  const state = gameState?.gameId === "ciao-ciao"
    ? (gameState.state as CiaoCiaoStateView)
    : null;
  const resolveColor = useResolvedPlayerColors(room?.players ?? null);
  if (!state) return null;

  const goals = state.goals[playerId] ?? 0;
  const stock = state.stocks[playerId] ?? 0;
  const bridgePos = state.bridgePositions[playerId];
  const colorIdx = state.playerIds.indexOf(playerId);
  const color = resolveColor(playerId, CIAO_PLAYER_COLORS[colorIdx]?.meeple ?? "#888");

  // 着順ポイント合計（1着=1pt, 2着=2pt, 3着=3pt）
  const slotPt = state.goalSlots
    .filter((s) => s.playerId === playerId)
    .reduce((sum, s) => sum + s.slot, 0);

  const isEliminated = bridgePos === null && stock === 0 && goals === 0;

  return (
    <div className="flex items-center gap-2 text-xs" style={{ color: playerLabelColor(CC.outline) }}>
      {/* ゴール数 */}
      <span
        className="px-1.5 py-0.5 rounded font-bold"
        style={{
          background: `light-dark(${CC.primaryContainer}, #194226)`,
          color: `light-dark(${CC.onPrimaryContainer}, ${CC.onPrimary})`,
        }}
      >
        <Star size={12} fill="currentColor" className="inline" /> {goals}
      </span>

      {/* 着順ポイント */}
      <span className="font-bold" style={{ color: `light-dark(${CC.primary}, ${CC.primaryContainer})` }}>
        {slotPt} pt
      </span>

      {/* ステータス */}
      {isEliminated && <span>脱落</span>}

      {/* 残りストック */}
      <span className="ml-auto flex items-center gap-0.5">
        {Array.from({ length: Math.min(stock, 6) }).map((_, i) => (
          <Meeple key={i} color={color} size={10} />
        ))}
        <span className="text-[0.65rem]">×{stock}</span>
      </span>
    </div>
  );
}
