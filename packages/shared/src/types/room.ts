export interface Player {
  id: string;
  name: string;
  userId?: string;
}

export interface RoomInfo {
  code: string;
  gameId: string;
  players: Player[];
  hostId: string;
  status: "waiting" | "playing" | "finished";
  /** 共通配信に内部状態を載せない。既存の通信形式との互換用。 */
  gameState: null;
}
