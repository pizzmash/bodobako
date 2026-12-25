import { NYAMENS_EVENT_NAMES, canPlaceOnDown, canPlaceOnUp, type NyaMensMove, type NyaMensPlayerView, type NyaMensTrack, type Player } from "@bodobako/shared";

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
  okami: { title: NYAMENS_EVENT_NAMES.okami, text: "全員が手札を1枚ずつ出します。出せない人がいれば修理失敗です。" },
  shirokuma: { title: NYAMENS_EVENT_NAMES.shirokuma, text: "指名した人の手札をランダムに1枚使います。" },
  tuning: { title: NYAMENS_EVENT_NAMES.tuning, text: "列の一番上の札を当番の手札と交換します。当番の手札が0枚なら見送ります。" },
};

export function fits(track: NyaMensTrack, destination: Destination, card: number) {
  switch (destination) {
    case "up": return canPlaceOnUp(card, track);
    case "down": return canPlaceOnDown(card, track);
    case "recycle": return track.recycleBox === null;
  }
}
