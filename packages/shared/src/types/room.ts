export interface Player {
  id: string;
  name: string;
  /** 旧ルーム・ゲストを含め、省略時は人間。 */
  kind?: "human" | "cpu";
  userId?: string;
}

export interface RoomInfo {
  code: string;
  gameId: string;
  players: Player[];
  hostId: string;
  status: "waiting" | "playing" | "finished";
  /** CPU対応の待機室のみ。現在の人間の席を確保した上でのCPU総数の上限。 */
  maxCpuSeats?: number;
  /** ゲームが通知を使う場合のみ。復帰猶予中のプレイヤーID。 */
  reconnectingPlayerIds?: string[];
  /** 共通配信に内部状態を載せない。既存の通信形式との互換用。 */
  gameState: null;
}
