import { quacks as q } from "@bodobako/shared";
import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { useRoom } from "../../context/RoomContext";
import { SeatMark } from "./Pieces";
import { status } from "./rules";

export default function QuacksPlayerSlot({ playerId }: PlayerSlotProps) {
  const { gameState, room } = useRoom();
  if (gameState?.gameId !== "quacks") return null;
  const { board, seats } = gameState.state;
  const p = seats.find((seat) => seat.id === playerId);
  if (!p) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-1 text-xs">
      <SeatMark seat={p.index} />
      <b className="bb-seat-value">{q.seatLetter(p.index)}席</b>
      {board.round > 0 && (
        <span>
          {p.score}点・白{p.white}/{p.limit}・#{q.end(p)}
        </span>
      )}
      <strong className={p.stopped === "バースト" ? "bb-seat-warning" : "bb-seat-value"}>{status(p, board)}</strong>
      {room?.reconnectingPlayerIds?.includes(p.id) && <strong className="bb-seat-warning">再接続待ち</strong>}
      {board.first === p.index && board.round > 0 && <span>開始席</span>}
    </div>
  );
}
