import type { GameResult } from "./protocol.js";

export type GameStatus = "playing" | "finished";

export interface GameLogEntry {
  /** ログを生成したプレイヤーのID */
  playerId: string;
  /** 表示するメッセージ */
  message: string;
  /** タグラベル（例: "Match", "Miss"） */
  tag?: string;
  /** タグの色（CSS color文字列） */
  tagColor?: string;
  /** ゲーム固有のメタデータ（クライアント側の拡張表示用） */
  metadata?: Record<string, unknown>;
}

/** 再現テスト・開発プレビュー用。指定しなければ各ゲーム本来の乱数と時刻を使う。 */
export interface GameRuntime {
  /** [0, 1) の乱数 */
  random(): number;
  /** Unix 時刻（ミリ秒） */
  now(): number;
}

/** その席に見える情報だけで判断する。候補数・先読みにはゲーム側で上限を設ける。 */
export interface GameCpu<TView, TMove> {
  /** 人数無制限のゲームでも有限の正の整数を指定する。 */
  maxSeats: number;
  /** 1対戦の全CPUの合計操作数。指定しない場合は共通の上限を使う。 */
  maxMovesPerGame?: number;
  /** 通常の手番だけでなく、同時選択・投票・確認などの未提出も判定する。 */
  canAct(view: Readonly<TView>, playerId: string): boolean;
  chooseMove(view: Readonly<TView>, playerId: string, random: () => number): TMove;
  /** 選択の例外や違反手があったときに1度だけ試す軽量な手。 */
  fallback?(view: Readonly<TView>, playerId: string): TMove;
}

export interface GameDefinition<TState = unknown, TMove = unknown, TView = TState> {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number | null;
  cpu?: GameCpu<TView, TMove>;
  roomOptions?: {
    /** 対戦中、再接続を待つ席のIDをルームに通知する。 */
    showReconnectingSeats?: boolean;
    /** 途中終了で順位を作らず、退出した席だけを結果に残す。 */
    unrankedOnForfeit?: boolean;
    /** 希望者が0人でも再戦に全員を参加させない。 */
    requireRematchRequests?: boolean;
  };

  createInitialState(playerIds: string[], hostId?: string, runtime?: GameRuntime): TState;
  /** 旧版の保存データを読み込むときに変換する。変更不要なら同じ参照を返す。 */
  restoreState?(state: TState, runtime?: GameRuntime): TState;
  /** 期限が来たときにサーバーが適用する手。at は Unix 時間（ミリ秒）。 */
  getTimer?(state: TState): { at: number; move: TMove } | null;
  /** rawデータをTMove型にパース。構造が不正な場合はnullを返す。 */
  parseMove(raw: unknown): TMove | null;
  validateMove(state: TState, move: TMove, playerId: string): boolean;
  /** 不成立の理由を送信者だけに示す。秘匿された選択の有無は返さない。 */
  getMoveError?(state: TState, move: TMove, playerId: string): string | null;
  applyMove(state: TState, move: TMove, playerId: string, runtime?: GameRuntime): TState;
  getStatus(state: TState): GameStatus;
  /** プレイヤーIDの順位リスト（1位から順）を返す。nullの場合は引き分け。 */
  getRanking(state: TState): string[] | null;
  /** 複数の勝者や全員敗北など順位だけで表せない結果 */
  getResult?(state: TState): GameResult;
  getCurrentPlayerId(state: TState | TView): string;
  /** 送信可能な本人用データを返す。全公開のゲームも明示する。 */
  getPlayerView(state: TState, playerId: string, runtime?: GameRuntime): TView;
  /** 初回表示と再接続時に復元できる公開ログ（新しい順）。 */
  getLogHistory?(state: TView): GameLogEntry[];
  /**
   * 状態遷移のログエントリを生成する。
   * prevState と newState の差分からログを生成して返す。
   * クライアントはこれを蓄積して表示する。
   */
  getLogEntries?(prevState: TView, newState: TView): GameLogEntry[];
}
