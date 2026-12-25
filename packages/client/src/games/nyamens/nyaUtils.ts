import { canPlaceOnDown, canPlaceOnUp, type NyaMensMove, type NyaMensPlayerView, type NyaMensTrack, type Player } from "@bodobako/shared";

export interface TableProps {
  state: NyaMensPlayerView;
  myId: string;
  players: Player[];
  onMove: (action: NyaMensMove) => void;
}

export type Lane = "up" | "down";
export type Destination = Lane | "recycle";

export function nameOf(players: Player[], id?: string) {
  return players.find(p => p.id === id)?.name ?? "相手";
}

export const eventInfo = {
  okami: { title: "オオカミ", text: "全員が手札を1枚ずつ出します。" },
  shirokuma: { title: "シロクマ", text: "指名した人の手札をランダムに1枚使います。" },
  tuning: { title: "チューニング", text: "列の一番上の札を当番の手札と交換します。" },
};

export function fits(track: NyaMensTrack, destination: Destination, card: number) {
  switch (destination) {
    case "up": return canPlaceOnUp(card, track);
    case "down": return canPlaceOnDown(card, track);
    case "recycle": return track.recycleBox === null;
  }
}

/** チューニングは交換対象を除いた列に対して配置ルールを適用する。 */
export function canSwap(track: NyaMensTrack, lane: Lane, card: number) {
  const pile = track[lane];
  return pile.length > 0 && fits({ ...track, [lane]: pile.slice(0, -1) }, lane, card);
}
