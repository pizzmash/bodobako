import type { Player, RoomInfo } from "./room.js";

export interface GameResult {
  ranking: string[] | null;
  /** 全員敗北は空配列で表す */
  winners?: string[];
  reason: string;
  /** 対戦を続行できず、勝敗・順位をつけなかった場合。 */
  aborted?: "cpu";
  /** ゲーム中に退出したプレイヤー（強制終了時のみ付与） */
  forfeitedBy?: { id: string; name: string };
}

/** 同じルーム内の再戦と、同じ対戦内の状態更新を区別する。 */
export interface GameSync {
  gameInstanceId: string;
  revision: number;
}

export interface RoomSnapshot {
  room: RoomInfo;
  playerId: string;
  /** この席から見える状態だけを格納する。 */
  gameState: unknown | null;
  gameResult: GameResult | null;
  resultPlayers: Player[] | null;
  rematchRequests: string[];
  sync: GameSync | null;
}

// --- ネイティブWebSocket用プロトコル型（Workers/DO向け） ---

export type WsClientMessage =
  | { type: "room:create"; reqId: string; playerName: string; gameId: string; sessionToken: string; idToken?: string }
  | { type: "room:join"; reqId: string; roomCode: string; playerName: string; sessionToken: string; idToken?: string }
  | { type: "session:reconnect"; reqId: string; sessionToken: string }
  | { type: "room:leave" }
  | { type: "room:set-cpu-count"; count: number }
  | { type: "game:start" }
  | { type: "game:move"; move: unknown }
  | { type: "game:rematch-request" }

export type WsAckSuccess<T = unknown> = { type: "ack"; reqId: string; ok: true; data: T };
export type WsAckError = { type: "ack"; reqId: string; ok: false; error: string };

export type WsServerMessage =
  | WsAckSuccess
  | WsAckError
  | { type: "room:updated"; room: RoomInfo }
  | { type: "game:started"; state: unknown; sync?: GameSync }
  | { type: "game:stateUpdated"; state: unknown; sync?: GameSync }
  | { type: "game:ended"; result: GameResult; resultPlayers?: Player[] }
  | { type: "room:left"; reason?: string }
  | { type: "error"; message: string }
  | { type: "game:rematch-updated"; playerIds: string[] }
