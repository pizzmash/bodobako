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
  /** ゲームが通知を使う場合のみ。復帰猶予中のプレイヤーID。 */
  reconnectingPlayerIds?: string[];
  /** 共通配信に内部状態を載せない。既存の通信形式との互換用。 */
  gameState: null;
}
