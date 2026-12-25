import type { BlokusState, BlokusTrigonState, RoomInfo } from "@bodobako/shared";
import { getCurrentPlayerId, trigonGetCurrentPlayerId } from "@bodobako/shared";
import { useMemo } from "react";

interface Options {
  state: BlokusState | BlokusTrigonState;
  playerId: string;
  room: RoomInfo;
}

/** 3人戦の共用色は全員が確認できる。実際の担当者は shared の手番判定を参照。 */
export function useBlokusDerivedState({ state, playerId, room }: Options) {
  const myIndex = state.playerIds.indexOf(playerId);
  const myColorIndices = useMemo(
    () => state.colorOwner.flatMap((owner, index) => owner === myIndex || owner === -1 ? [index] : []),
    [state.colorOwner, myIndex],
  );
  const turnId = "numColors" in state ? trigonGetCurrentPlayerId(state) : getCurrentPlayerId(state);
  const turnPlayerName = room.players.find(p => p.id === turnId)?.name ?? "相手";
  return { myColorIndices, turnPlayerName };
}
