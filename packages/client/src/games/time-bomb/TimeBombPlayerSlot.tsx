import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { useRoom } from "../../context/RoomContext";

export default function TimeBombPlayerSlot({ playerId, isCurrentPlayer }: PlayerSlotProps) {
  const { gameState, gameResult } = useRoom();
  if (gameState?.gameId !== "time-bomb") return null;
  const { board, seats } = gameState.state;
  const index = seats.findIndex(s => s.id === playerId);
  const seat = seats[index];
  if (!seat) return null;
  const setup = board.phase === "setup";
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
      <b>{index + 1}番席</b>
      {setup ? (index === 0 && !gameResult && "最初のニッパー係") :
        <span>残り{seat.wires.filter(w => w === null).length}枚</span>}
      {isCurrentPlayer && <b className="text-amber-800">{setup ? "設定中" : "ニッパー係"}</b>}
    </div>
  );
}
