import { computeRemainingCells, trigonComputeRemainingCells } from "@bodobako/shared";
import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { useRoom } from "../../context/RoomContext";
import { BLOKUS_COLORS, type TableState } from "./constants";

/** プレイヤー欄と狭い盤面で同じ色名と残りマスを表示する。 */
export function BlokusCount({ state, ci }: { state: TableState; ci: number }) {
  const trigon = "numColors" in state;
  const count = trigon ? trigonComputeRemainingCells(state, ci) : computeRemainingCells(state, ci);
  const { fill, label } = BLOKUS_COLORS[ci];
  return (
    <span className="blk-count inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums"
      data-eliminated={state.eliminated[ci] || undefined}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill={fill} aria-hidden>
        <path d={trigon ? "M8 1 0 15H16Z" : "M1 1H8V8H15V15H1Z"} />
      </svg>
      {label} <b>{count}</b><span>マス</span>
      {state.eliminated[ci] && <span className="sr-only">配置終了</span>}
    </span>
  );
}

export function BlokusPlayerSlot({ playerId }: PlayerSlotProps) {
  const { gameState } = useRoom();
  if (gameState?.gameId !== "blokus" && gameState?.gameId !== "blokus-trigon") return null;
  const { state } = gameState;
  const index = state.playerIds.indexOf(playerId);
  if (index < 0) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs">
      {state.colorOwner.map((owner, ci) => owner === index && <BlokusCount key={ci} state={state} ci={ci} />)}
    </div>
  );
}
