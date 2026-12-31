import { getCurrentPlayerId, trigonGetCurrentPlayerId } from "@bodobako/shared";
import { useRoom } from "../../../context/RoomContext";
import type { TableState } from "../constants";

/** 3人戦の共用色は全員が確認できる。実際の担当者は shared の手番判定を参照。 */
export function useBlokusDerivedState(state: TableState) {
  const { playerId, room } = useRoom();
  const myColorIndices = state.colorOwner.flatMap((owner, index) =>
    owner === -1 || state.playerIds[owner] === playerId ? [index] : [],
  );
  const turnId = "numColors" in state ? trigonGetCurrentPlayerId(state) : getCurrentPlayerId(state);
  const turnPlayerName = room?.players.find(p => p.id === turnId)?.name ?? "相手";
  return { myColorIndices, turnPlayerName };
}
