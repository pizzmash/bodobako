import type {
    GameDefinition,
    GameResult,
    GameSync,
    RoomSnapshot,
    Player,
    RoomInfo,
    WsClientMessage,
    WsServerMessage,
} from "@bodobako/shared";
import { getGameDefinition, resolveStoredGameId } from "@bodobako/shared";
import { ROOM_AUTH_ERROR, verifyFirebaseToken } from "./lib/verifyFirebaseToken.js";

const DEFAULT_DISCONNECT_GRACE_MS = 30_000;

// --- メッセージバリデーション ---

function parseClientMessage(raw: unknown): WsClientMessage | null {
  if (typeof raw !== "object" || raw === null) return null;
  const msg = raw as Record<string, unknown>;

  switch (msg.type) {
    case "room:create":
      if (typeof msg.reqId !== "string" || typeof msg.playerName !== "string" ||
          typeof msg.gameId !== "string" || typeof msg.sessionToken !== "string") return null;
      return msg as Extract<WsClientMessage, { type: "room:create" }>;

    case "room:join":
      if (typeof msg.reqId !== "string" || typeof msg.roomCode !== "string" ||
          typeof msg.playerName !== "string" || typeof msg.sessionToken !== "string") return null;
      if (msg.idToken !== undefined && typeof msg.idToken !== "string") return null;
      return msg as Extract<WsClientMessage, { type: "room:join" }>;

    case "session:reconnect":
      if (typeof msg.reqId !== "string" || typeof msg.sessionToken !== "string") return null;
      return msg as Extract<WsClientMessage, { type: "session:reconnect" }>;

    case "room:leave":
      return { type: "room:leave" };

    case "game:start":
      return { type: "game:start" };

    case "game:rematch-request":
      return { type: "game:rematch-request" };

    case "game:move":
      if (!("move" in msg)) return null;
      return { type: "game:move", move: msg.move };

    default:
      return null;
  }
}

interface RoomState {
  code: string;
  gameId: string;
  players: Player[];
  hostId: string;
  status: "waiting" | "playing" | "finished";
  gameState: unknown | null;
  gameResult: GameResult | null;
  // 旧ルームは loadRoom で補完する。
  resultPlayers?: Player[] | null;
  sync?: GameSync;
  /** sessionToken -> playerId */
  sessions: Record<string, string>;
  /** playerId -> 退出期限 (msエポック) — alarm用 */
  pendingRemovals: Record<string, number>;
  /** 再戦希望を送ったplayerId一覧 */
  rematchRequests: string[];
}

interface RoomSessionEnv {
  FIREBASE_PROJECT_ID?: string;
  /** dev/test 環境でのみ設定。WS切断後のルーム削除タイマー(ms)を短縮できる */
  DISCONNECT_GRACE_MS?: string;
}

export class RoomSession implements DurableObject {
  private state: DurableObjectState;
  private env: RoomSessionEnv;
  private room: RoomState | null = null;

  constructor(state: DurableObjectState, env: RoomSessionEnv) {
    this.state = state;
    this.env = env;
  }

  // ---------------------------------------------------------------------------
  // Durable Object lifecycle
  // ---------------------------------------------------------------------------

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/exists" && request.method === "GET") {
      const room = await this.state.storage.get("room");
      return new Response(null, { status: room ? 200 : 404 });
    }
    if (url.pathname === "/ws") {
      return this.handleWebSocket(request, url);
    }
    if (url.pathname === "/init" && request.method === "POST") {
      return this.handleInit(request);
    }
    if (url.pathname === "/info" && request.method === "GET") {
      return this.handleInfo();
    }
    if (url.pathname === "/invite-meta" && request.method === "GET") {
      return this.handleInviteMeta(url);
    }

    return new Response("Not found", { status: 404 });
  }

  async alarm(): Promise<void> {
    await this.loadActiveRoom(true);
  }

  /** alarm が遅れた場合も、期限以降の操作や再接続を先に受理しない。 */
  private async loadActiveRoom(fromAlarm = false): Promise<void> {
    await this.loadRoom();
    if (!this.room) return;
    const now = Date.now();
    const expired = Object.entries(this.room.pendingRemovals)
      .filter(([, deadline]) => deadline <= now)
      .sort((a, b) => a[1] - b[1]);
    const def = getGameDefinition(this.room.gameId);
    const timer = this.gameTimer(def);
    // 先に退出が成立した対戦は進めない。同時刻も退出を優先する。
    if (def && timer && timer.at <= now && (!expired.length || timer.at < expired[0][1])) {
      await this.applyGameMove(def, timer.move, "");
    }
    if (expired.length) await this.removePlayers(expired.map(([id]) => id));
    else if (fromAlarm && (!timer || timer.at > now)) await this.scheduleAlarm();
  }

  private gameTimer(def: GameDefinition | undefined) {
    return this.room?.status === "playing" && this.room.gameState
      ? def?.getTimer?.(this.room.gameState)
      : null;
  }

  /** Durable Object の alarm は1つだけ。全席の退出とゲームの最も早い期限を使う。 */
  private async scheduleAlarm() {
    const deadlines = Object.values(this.room?.pendingRemovals ?? {});
    const timer = this.room && this.gameTimer(getGameDefinition(this.room.gameId));
    if (timer) deadlines.push(timer.at);
    if (deadlines.length) await this.state.storage.setAlarm(Math.min(...deadlines));
    else await this.state.storage.deleteAlarm();
  }

  private async cancelRemoval(playerId: string) {
    if (!this.room?.pendingRemovals[playerId]) return;
    delete this.room.pendingRemovals[playerId];
    await this.saveRoom(true);
  }

  // ---------------------------------------------------------------------------
  // HTTP handlers
  // ---------------------------------------------------------------------------

  private async handleInit(request: Request): Promise<Response> {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "リクエストボディが不正です" }, { status: 400 });
    }

    if (typeof body !== "object" || body === null) {
      return Response.json({ error: "リクエストボディが不正です" }, { status: 400 });
    }

    const b = body as Record<string, unknown>;
    const { code, gameId, playerName, sessionToken, userId } = b;

    if (typeof code !== "string" || !code) {
      return Response.json({ error: "code は必須です" }, { status: 400 });
    }
    if (typeof gameId !== "string" || !gameId.trim()) {
      return Response.json({ error: "gameId は必須です" }, { status: 400 });
    }
    if (typeof playerName !== "string" || !playerName.trim() || playerName.trim().length > 20) {
      return Response.json({ error: "playerName は1〜20文字で入力してください" }, { status: 400 });
    }
    if (typeof sessionToken !== "string" || !sessionToken) {
      return Response.json({ error: "sessionToken は必須です" }, { status: 400 });
    }
    if (!getGameDefinition(gameId)) {
      return Response.json({ error: `不明なゲームID: ${gameId}` }, { status: 400 });
    }

    const trimmedPlayerName = playerName.trim();

    await this.loadRoom();
    if (this.room) {
      return Response.json({ error: "ルームはすでに存在します" }, { status: 409 });
    }

    const playerId = crypto.randomUUID();
    const player: Player = { id: playerId, name: trimmedPlayerName };
    if (typeof userId === "string" && userId) player.userId = userId;

    this.room = {
      code,
      gameId,
      players: [player],
      hostId: playerId,
      status: "waiting",
      gameState: null,
      gameResult: null,
      sessions: { [sessionToken]: playerId },
      pendingRemovals: {},
      rematchRequests: [],
    };
    await this.saveRoom();
    return Response.json({ playerId });
  }

  private async handleInfo(): Promise<Response> {
    await this.loadRoom();
    if (!this.room) return Response.json({ error: "ルームなし" }, { status: 404 });
    return Response.json(this.toAdminInfo());
  }

  private async handleInviteMeta(url: URL): Promise<Response> {
    await this.loadRoom();
    if (!this.room) return Response.json({ error: "ルームなし" }, { status: 404 });

    const uid = (url.searchParams.get("uid") ?? "").trim();
    if (!uid) return Response.json({ error: "uid は必須です" }, { status: 400 });

    const inviter = this.room.players.find((player) => player.userId === uid);
    if (!inviter) {
      return Response.json({ error: "このルームの参加者ではありません" }, { status: 403 });
    }

    return Response.json({
      code: this.room.code,
      gameId: this.room.gameId,
      status: this.room.status,
      inviterName: inviter.name,
      isHost: inviter.id === this.room.hostId,
    });
  }

  // ---------------------------------------------------------------------------
  // WebSocket handling (Hibernation API)
  // ---------------------------------------------------------------------------

  private async handleWebSocket(request: Request, url: URL): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }

    await this.loadActiveRoom();
    const sessionToken = url.searchParams.get("sessionToken") ?? "";
    if (url.searchParams.get("resume") === "1" && !this.room?.sessions[sessionToken]) {
      // 自動復帰のときだけ、ルーム消滅後もクライアントに再試行の終了を伝える。
      const { 0: client, 1: server } = new WebSocketPair();
      this.state.acceptWebSocket(server);
      server.send(JSON.stringify({ type: "room:left", reason: "ルームへの復帰期限を過ぎました" } satisfies WsServerMessage));
      server.close(1000);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (!this.room) {
      return new Response("ルームが見つかりません", { status: 404 });
    }

    const { 0: client, 1: server } = new WebSocketPair();

    // Hibernation API: タグでセッションを紐付け
    this.state.acceptWebSocket(server, [sessionToken]);

    // 既存セッションなら再接続
    const existingPlayerId = this.room.sessions[sessionToken];
    if (existingPlayerId) {
      const playerExists = this.room.players.some((p) => p.id === existingPlayerId);
      if (playerExists) {
        // 切断タイマーをキャンセル
        await this.cancelRemoval(existingPlayerId);

        const snapshot = this.snapshot(existingPlayerId);
        queueMicrotask(() => {
          this.sendAck(server, "reconnect", snapshot, true);
          this.broadcast({ type: "room:updated", room: this.toRoomInfo() });
        });
      }
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  // Hibernation API: メッセージ受信
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.loadActiveRoom();
    if (!this.room) return;

    const sessionToken = this.sessionToken(ws);
    const playerId = this.room.sessions[sessionToken];

    // JSON パース + 構造バリデーション
    let parsed: unknown;
    try {
      parsed = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message));
    } catch {
      ws.send(JSON.stringify({ type: "error", message: "不正なメッセージ形式です" } satisfies WsServerMessage));
      return;
    }

    const msg = parseClientMessage(parsed);
    if (!msg) {
      ws.send(JSON.stringify({ type: "error", message: "不正なメッセージ形式です" } satisfies WsServerMessage));
      return;
    }

    // 未認証接続: room:join と session:reconnect のみ許可
    if (!playerId) {
      if (msg.type === "room:join") {
        await this.handleJoin(ws, msg, sessionToken);
      } else if (msg.type === "session:reconnect") {
        await this.handleReconnect(ws, msg);
      } else if ("reqId" in msg && typeof msg.reqId === "string") {
        this.sendAck(ws, msg.reqId, { error: "先にルームに参加してください" }, false);
      } else {
        ws.send(JSON.stringify({ type: "error", message: "先にルームに参加してください" } satisfies WsServerMessage));
      }
      return;
    }

    await this.handleMessage(ws, msg, playerId, sessionToken);
  }

  // Hibernation API: 切断
  async webSocketClose(ws: WebSocket, code: number, reason: string, wasClean: boolean): Promise<void> {
    await this.loadRoom();
    if (!this.room) return;

    const sessionToken = this.sessionToken(ws);
    const playerId = this.room.sessions[sessionToken];

    if (!playerId || this.room.pendingRemovals[playerId]) return;
    // ページ再読み込みでは新しい接続が先に開くことがある。
    if (this.state.getWebSockets().some((other) =>
      other !== ws && other.readyState === WebSocket.OPEN && this.sessionToken(other) === sessionToken
    )) return;

    // 切断タイマーをセット（デフォルト30秒後にalarm発火、env.DISCONNECT_GRACE_MSで上書き可）
    const graceMs = this.env.DISCONNECT_GRACE_MS
      ? parseInt(this.env.DISCONNECT_GRACE_MS, 10)
      : DEFAULT_DISCONNECT_GRACE_MS;
    const fireAt = Date.now() + graceMs;
    this.room.pendingRemovals[playerId] = fireAt;
    await this.saveRoom(true);
    if (this.showReconnectingSeats()) {
      this.broadcast({ type: "room:updated", room: this.toRoomInfo() });
    }
  }

  async webSocketError(ws: WebSocket, error: unknown): Promise<void> {
    await this.webSocketClose(ws, 1011, "Error", false);
  }

  // ---------------------------------------------------------------------------
  // Message dispatch
  // ---------------------------------------------------------------------------

  private async handleMessage(
    ws: WebSocket,
    msg: WsClientMessage,
    playerId: string | undefined,
    sessionToken: string
  ): Promise<void> {
    switch (msg.type) {
      case "room:create":
        this.sendAck(ws, msg.reqId, { error: "このエンドポイントではルーム作成できません" }, false);
        break;

      case "room:join":
        await this.handleJoin(ws, msg, sessionToken);
        break;

      case "session:reconnect":
        await this.handleReconnect(ws, msg);
        break;

      case "room:leave":
        if (playerId) await this.removePlayers([playerId]);
        break;

      case "game:start":
        if (playerId) await this.handleGameStart(ws, playerId);
        break;

      case "game:move":
        if (playerId) await this.handleGameMove(ws, playerId, msg.move);
        break;

      case "game:rematch-request":
        if (playerId) await this.handleRematchRequest(playerId);
        break;
    }
  }

  private async handleJoin(
    ws: WebSocket,
    msg: Extract<WsClientMessage, { type: "room:join" }>,
    sessionToken: string
  ): Promise<void> {
    if (!this.room) {
      this.sendAck(ws, msg.reqId, { error: "ルームが見つかりません" }, false);
      return;
    }
    const trimmedName = msg.playerName.trim();
    if (!trimmedName || trimmedName.length > 20) {
      this.sendAck(ws, msg.reqId, { error: "プレイヤー名は1〜20文字で入力してください" }, false);
      return;
    }
    // idToken が提供された場合は Firebase で検証して userId を取得
    let userId: string | undefined;
    if (msg.idToken && this.env.FIREBASE_PROJECT_ID) {
      const verified = await verifyFirebaseToken(msg.idToken, this.env.FIREBASE_PROJECT_ID);
      if (verified) userId = verified.uid;
    }

    // 認証待ちの間にルームが消えたり、別の接続から参加済みになったりすることがある。
    if (!this.room || ws.readyState !== WebSocket.OPEN) {
      if (ws.readyState === WebSocket.OPEN) this.sendAck(ws, msg.reqId, { error: "ルームが見つかりません" }, false);
      return;
    }
    const existingId = this.room.sessions[sessionToken];
    if (existingId) {
      // ロビーでコードを入力し直した同じ席も、再読込と同じ視界に戻す。
      this.sendAck(ws, msg.reqId, this.snapshot(existingId), true);
      return;
    }
    if (msg.idToken !== undefined && !userId) {
      this.sendAck(ws, msg.reqId, { error: ROOM_AUTH_ERROR }, false);
      return;
    }
    if (this.room.status !== "waiting") {
      this.sendAck(ws, msg.reqId, { error: "ゲームはすでに開始されています" }, false);
      return;
    }
    const maxPlayers = getGameDefinition(this.room.gameId)?.maxPlayers ?? null;
    if (maxPlayers != null && this.room.players.length >= maxPlayers) {
      this.sendAck(ws, msg.reqId, { error: "ルームが満員です" }, false);
      return;
    }

    const playerId = crypto.randomUUID();
    const player: Player = { id: playerId, name: trimmedName };
    if (userId) player.userId = userId;
    this.room.players.push(player);
    this.room.sessions[sessionToken] = playerId;
    await this.saveRoom();

    this.sendAck(ws, msg.reqId, this.snapshot(playerId), true);
    this.broadcast({ type: "room:updated", room: this.toRoomInfo() });
  }

  private async handleReconnect(
    ws: WebSocket,
    msg: Extract<WsClientMessage, { type: "session:reconnect" }>
  ): Promise<void> {
    if (!this.room) {
      this.sendAck(ws, msg.reqId, { error: "ルームなし" }, false);
      return;
    }

    const playerId = this.room.sessions[msg.sessionToken];
    if (!playerId || !this.room.players.some((p) => p.id === playerId)) {
      this.sendAck(ws, msg.reqId, { error: "セッションが見つかりません" }, false);
      return;
    }

    // 切断タイマーをキャンセル
    await this.cancelRemoval(playerId);

    // タグは accept 後に変更できない。明示的な復帰も休眠後まで同じ席に紐付ける。
    ws.serializeAttachment(msg.sessionToken);
    this.sendAck(ws, msg.reqId, this.snapshot(playerId), true);
    this.broadcast({ type: "room:updated", room: this.toRoomInfo() });
  }

  private detachSeats(room: RoomState, ids: string[]) {
    for (const ws of this.state.getWebSockets()) {
      if (ids.includes(room.sessions[this.sessionToken(ws)]) && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "room:left" } satisfies WsServerMessage));
      }
    }
    for (const [token, id] of Object.entries(room.sessions)) {
      if (ids.includes(id)) delete room.sessions[token];
    }
    for (const id of ids) delete room.pendingRemovals[id];
  }

  /** 明示的な退出と猶予切れで、席・ホスト・結果・再戦希望を同じ規則で更新する。 */
  private async removePlayers(ids: string[]) {
    const room = this.room;
    if (!room) return;
    const previous = room.players;
    const leaving = previous.find((p) => p.id === ids[0]);
    const remaining = previous.filter((p) => !ids.includes(p.id));
    this.detachSeats(room, ids);
    room.players = remaining;
    if (!remaining.length) {
      this.room = null;
      await this.state.storage.deleteAlarm();
      await this.state.storage.deleteAll();
      return;
    }
    if (ids.includes(room.hostId)) {
      room.hostId = (remaining.find((p) => !room.pendingRemovals[p.id]) ?? remaining[0]).id;
    }
    const requests = room.rematchRequests;
    room.rematchRequests = requests.filter((id) => !ids.includes(id));
    const forfeit = room.status === "playing" && leaving;
    if (forfeit) {
      room.status = "finished";
      room.resultPlayers = previous;
      room.gameResult = {
        ranking: getGameDefinition(room.gameId)?.roomOptions?.unrankedOnForfeit
          ? null
          : [...previous.filter((p) => p.id !== leaving.id).map((p) => p.id), leaving.id],
        reason: "退出",
        forfeitedBy: { id: leaving.id, name: leaving.name },
      };
    }
    await this.saveRoom(true);
    if (forfeit && room.gameResult) {
      this.broadcast({ type: "game:ended", result: room.gameResult, resultPlayers: previous });
    }
    this.broadcast({ type: "room:updated", room: this.toRoomInfo() });
    if (requests.length !== room.rematchRequests.length) {
      this.broadcast({ type: "game:rematch-updated", playerIds: room.rematchRequests });
    }
  }

  private async handleGameStart(ws: WebSocket, playerId: string): Promise<void> {
    if (!this.room) return;

    if (playerId !== this.room.hostId) {
      ws.send(JSON.stringify({ type: "error", message: "ホストのみ開始できます" } satisfies WsServerMessage));
      return;
    }
    if (this.room.status === "playing") {
      ws.send(JSON.stringify({ type: "error", message: "ゲームはすでに開始されています" } satisfies WsServerMessage));
      return;
    }
    const def = getGameDefinition(this.room.gameId);
    if (!def) {
      ws.send(JSON.stringify({ type: "error", message: "ゲームが見つかりません" } satisfies WsServerMessage));
      return;
    }

    // 確認画面を開いてから誰かが退出しても、不成立の再戦で席や結果を消さない。
    const requests = this.room.rematchRequests;
    const participants = this.room.status === "finished" && (requests.length || def.roomOptions?.requireRematchRequests)
      ? this.room.players.filter((p) => requests.includes(p.id))
      : this.room.players;
    if (participants.length < def.minPlayers || !participants.some((p) => p.id === playerId)) {
      ws.send(JSON.stringify({ type: "error", message: "プレイヤーが足りません" } satisfies WsServerMessage));
      return;
    }

    try {
      const playerIds = participants.map((p) => p.id);
      for (let i = playerIds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [playerIds[i], playerIds[j]] = [playerIds[j], playerIds[i]];
      }

      const state = def.createInitialState(playerIds, this.room.hostId);
      const removed = this.room.players.filter((p) => !playerIds.includes(p.id));
      if (removed.length) this.detachSeats(this.room, removed.map((p) => p.id));
      this.room.players = participants;
      this.room.gameResult = null;
      this.room.rematchRequests = [];
      this.room.sync = { gameInstanceId: crypto.randomUUID(), revision: 0 };
      this.room.resultPlayers = null;
      this.room.status = "playing";
      this.room.gameState = state;
      await this.saveRoom(removed.length > 0 || !!this.gameTimer(def));

      this.broadcast({ type: "room:updated", room: this.toRoomInfo() });
      this.broadcastGameState("game:started");
    } catch (e: unknown) {
      ws.send(JSON.stringify({ type: "error", message: (e as Error).message } satisfies WsServerMessage));
    }
  }

  private async handleRematchRequest(playerId: string): Promise<void> {
    if (!this.room || this.room.status !== "finished") return;
    if (!this.room.rematchRequests.includes(playerId)) {
      this.room.rematchRequests.push(playerId);
      await this.saveRoom();
      this.broadcast({ type: "game:rematch-updated", playerIds: this.room.rematchRequests });
    }
  }

  private async handleGameMove(ws: WebSocket, playerId: string, move: unknown): Promise<void> {
    if (!this.room || this.room.status !== "playing" || !this.room.gameState) {
      ws.send(JSON.stringify({ type: "error", message: "ゲームが進行中ではありません" } satisfies WsServerMessage));
      return;
    }

    const def = getGameDefinition(this.room.gameId);
    if (!def) return;

    const parsedMove = def.parseMove(move);
    if (parsedMove === null) {
      ws.send(JSON.stringify({ type: "error", message: "無効な手です" } satisfies WsServerMessage));
      return;
    }

    if (!def.validateMove(this.room.gameState, parsedMove, playerId)) {
      const message = def.getMoveError?.(this.room.gameState, parsedMove, playerId) ?? "無効な手です";
      ws.send(JSON.stringify({ type: "error", message } satisfies WsServerMessage));
      return;
    }

    await this.applyGameMove(def, parsedMove, playerId);
  }

  private async applyGameMove(def: GameDefinition, move: unknown, playerId: string): Promise<void> {
    if (!this.room) return;
    const previousDeadline = this.gameTimer(def)?.at;
    const newState = def.applyMove(this.room.gameState, move, playerId);
    this.room.gameState = newState;
    if (this.room.sync) this.room.sync.revision++;

    const status = def.getStatus(newState);
    if (status === "finished") {
      const ranking = def.getRanking(newState);
      this.room.status = "finished";
      this.room.resultPlayers = [...this.room.players];
      this.room.gameResult = def.getResult?.(newState) ?? {
        ranking,
        reason: ranking && ranking.length > 0 ? "勝利" : "引き分け",
      };
      await this.saveRoom(previousDeadline != null);

      this.broadcastGameState("game:stateUpdated");
      this.broadcast({ type: "room:updated", room: this.toRoomInfo() });
      this.broadcast({ type: "game:ended", result: this.room.gameResult, resultPlayers: this.room.resultPlayers });
    } else {
      await this.saveRoom(previousDeadline !== this.gameTimer(def)?.at);
      this.broadcastGameState("game:stateUpdated");
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private sessionToken(ws: WebSocket): string {
    return ws.deserializeAttachment() ?? this.state.getTags(ws)[0] ?? "";
  }

  private snapshot(playerId: string): RoomSnapshot {
    if (!this.room) throw new Error("Room not initialized");
    return {
      room: this.toRoomInfo(),
      playerId,
      gameState: this.getPlayerView(playerId),
      gameResult: this.room.gameResult,
      resultPlayers: this.room.resultPlayers ?? null,
      rematchRequests: [...this.room.rematchRequests],
      sync: this.room.sync ?? null,
    };
  }

  private broadcast(msg: WsServerMessage): void {
    const json = JSON.stringify(msg);
    for (const ws of this.state.getWebSockets()) {
      if (!this.room?.sessions[this.sessionToken(ws)]) continue;
      try {
        ws.send(json);
      } catch {
        // 切断済みのWSは無視
      }
    }
  }

  private broadcastGameState(event: "game:started" | "game:stateUpdated"): void {
    if (!this.room?.gameState) return;
    for (const ws of this.state.getWebSockets()) {
      const pid = this.room.sessions[this.sessionToken(ws)];
      if (!pid) continue;
      const msg: WsServerMessage = { type: event, state: this.getPlayerView(pid), sync: this.room.sync };
      try {
        ws.send(JSON.stringify(msg));
      } catch {
        // 切断済みの WS は無視
      }
    }
  }

  private getPlayerView(playerId: string): unknown {
    if (!this.room?.gameState) return null;
    const def = getGameDefinition(this.room.gameId);
    return def?.getPlayerView(this.room.gameState, playerId) ?? null;
  }

  private sendAck(ws: WebSocket, reqId: string, data: unknown, ok: true): void;
  private sendAck(ws: WebSocket, reqId: string, data: { error: string }, ok: false): void;
  private sendAck(ws: WebSocket, reqId: string, data: unknown, ok: boolean): void {
    let msg: WsServerMessage;
    if (ok) {
      msg = { type: "ack", reqId, ok: true, data };
    } else {
      msg = { type: "ack", reqId, ok: false, error: (data as { error: string }).error };
    }
    ws.send(JSON.stringify(msg));
  }

  private showReconnectingSeats() {
    return this.room?.status === "playing" && getGameDefinition(this.room.gameId)?.roomOptions?.showReconnectingSeats;
  }

  private toRoomInfo(): RoomInfo {
    if (!this.room) throw new Error("Room not initialized");
    return {
      code: this.room.code,
      gameId: this.room.gameId,
      players: this.room.players,
      hostId: this.room.hostId,
      status: this.room.status,
      ...(this.showReconnectingSeats() && { reconnectingPlayerIds: Object.keys(this.room.pendingRemovals) }),
      gameState: null,
    };
  }

  private toAdminInfo() {
    if (!this.room) return null;
    const connectedSessions = new Set(
      this.state.getWebSockets().map((ws) => this.sessionToken(ws))
    );
    return {
      code: this.room.code,
      gameId: this.room.gameId,
      status: this.room.status,
      hostId: this.room.hostId,
      playerCount: this.room.players.length,
      players: this.room.players.map((p) => ({
        id: p.id,
        name: p.name,
        connected: Object.entries(this.room!.sessions).some(
          ([token, pid]) => pid === p.id && connectedSessions.has(token)
        ),
        isHost: p.id === this.room!.hostId,
        pendingRemoval: p.id in this.room!.pendingRemovals,
      })),
      hasGameState: this.room.gameState != null,
      hasGameResult: this.room.gameResult != null,
    };
  }

  private async loadRoom(): Promise<void> {
    if (this.room) return;
    const saved = await this.state.storage.get<RoomState>("room");
    if (saved) {
      const gameId = resolveStoredGameId(saved.gameId);
      const renamed = gameId !== saved.gameId;
      saved.gameId = gameId;
      const needsSync = saved.gameState != null && !saved.sync;
      const needsPlayers = saved.gameResult != null && !saved.resultPlayers;
      if (needsSync) saved.sync = { gameInstanceId: crypto.randomUUID(), revision: 0 };
      if (needsPlayers) saved.resultPlayers = [...saved.players];
      const restored = saved.gameState && getGameDefinition(gameId)?.restoreState?.(saved.gameState);
      const migrated = restored != null && restored !== saved.gameState;
      if (migrated) saved.gameState = restored;
      this.room = saved;
      // 復帰直後に再び休眠しても、次の手を同じ対戦の更新として受け取れるようにする。
      if (needsSync || needsPlayers || renamed || migrated) await this.saveRoom(migrated);
    }
  }

  private async saveRoom(reschedule = false): Promise<void> {
    if (!this.room) return;
    await Promise.all([
      this.state.storage.put("room", this.room),
      reschedule && this.scheduleAlarm(),
    ]);
  }
}
