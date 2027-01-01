import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { useRoom } from "../../context/RoomContext";
import { remaining } from "./remaining";

export default function PlayerSlot({ playerId }: PlayerSlotProps) {
  const { gameState } = useRoom();
  if (gameState?.gameId !== "geister") return null;
  const { order, ready, pieces } = gameState.state;
  const counts = remaining(pieces, playerId);
  return (
    <div className="flex flex-wrap justify-between gap-2 text-sm">
      <span className="bb-seat-note">{order[0] === playerId ? "先手" : "後手"}</span>
      {ready.length < 2
        ? <span>{ready.includes(playerId) ? "配置済み" : "配置中"}</span>
        : <span className="bb-seat-value">残り　青 {counts.blue}　赤 {counts.red}</span>}
    </div>
  );
}
