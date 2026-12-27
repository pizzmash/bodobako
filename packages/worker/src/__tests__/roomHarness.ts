import { SELF } from "cloudflare:test";

/** WebSocket のメッセージを順番に受け取れるキュー */
function createMsgQueue(ws: WebSocket) {
  const msgs: unknown[] = [];
  const resolvers: ((msg: unknown) => void)[] = [];

  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data as string);
    if (resolvers.length > 0) {
      resolvers.shift()!(msg);
    } else {
      msgs.push(msg);
    }
  });

  return {
    /** 次のメッセージを受け取る */
    next(): Promise<unknown> {
      if (msgs.length > 0) return Promise.resolve(msgs.shift()!);
      return new Promise((resolve) => resolvers.push(resolve));
    },
    /** 指定した type のメッセージが来るまで待つ（他のメッセージはスキップ） */
    async nextOfType(type: string): Promise<unknown> {
      for (let i = 0; i < 10; i++) {
        const msg = await this.next() as { type: string };
        if (msg.type === type) return msg;
      }
      throw new Error(`Expected message type "${type}" but not received within 10 messages`);
    },
  };
}

// -------------------------------------------------------------------------
// ヘルパー: ルーム作成・WS接続
// -------------------------------------------------------------------------

/** ルームを作成して code と sessionToken を返す */
export async function createRoom(
  playerName = "Alice",
  gameId = "aiuebattle"
): Promise<{ code: string; sessionToken: string; playerId: string }> {
  const sessionToken = crypto.randomUUID();
  const res = await SELF.fetch("http://example.com/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerName, gameId, sessionToken }),
  });
  if (!res.ok) {
    const err = await res.json<{ error: string }>();
    throw new Error(`createRoom failed: ${err.error}`);
  }
  const { code, playerId } = await res.json<{ code: string; playerId: string }>();
  return { code, sessionToken, playerId };
}

/** WebSocket に接続してメッセージキューを返す */
export async function connectWs(code: string, sessionToken: string, resume = false) {
  const res = await SELF.fetch(
    `http://example.com/rooms/${code}/ws?sessionToken=${encodeURIComponent(sessionToken)}${resume ? "&resume=1" : ""}`,
    { headers: { Upgrade: "websocket", Connection: "upgrade" } }
  );
  if (res.status !== 101) throw new Error(`WebSocket upgrade failed: ${res.status}`);

  const ws = res.webSocket!;
  ws.accept();
  const queue = createMsgQueue(ws);
  return { ws, queue };
}

/** WS メッセージを送信して次のメッセージを受け取る */
export async function sendMsg(ws: WebSocket, queue: ReturnType<typeof createMsgQueue>, msg: unknown) {
  const next = queue.next();
  ws.send(JSON.stringify(msg));
  return next;
}
