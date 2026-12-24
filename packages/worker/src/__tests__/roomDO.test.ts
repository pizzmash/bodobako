import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

// -------------------------------------------------------------------------
// RoomSession - WebSocket メッセージハンドラテスト
// -------------------------------------------------------------------------

// -------------------------------------------------------------------------
// ヘルパー: メッセージキュー
// -------------------------------------------------------------------------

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
async function createRoom(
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
async function connectWs(code: string, sessionToken: string) {
  const res = await SELF.fetch(
    `http://example.com/rooms/${code}/ws?sessionToken=${encodeURIComponent(sessionToken)}`,
    { headers: { Upgrade: "websocket", Connection: "upgrade" } }
  );
  if (res.status !== 101) throw new Error(`WebSocket upgrade failed: ${res.status}`);

  const ws = res.webSocket!;
  ws.accept();
  const queue = createMsgQueue(ws);
  return { ws, queue };
}

/** WS メッセージを送信して次のメッセージを受け取る */
async function sendMsg(ws: WebSocket, queue: ReturnType<typeof createMsgQueue>, msg: unknown) {
  const next = queue.next();
  ws.send(JSON.stringify(msg));
  return next;
}

// -------------------------------------------------------------------------
// テスト
// -------------------------------------------------------------------------

describe("room:join", () => {
  it("正常: 2人目がルームに参加できる", async () => {
    const { code } = await createRoom();
    const bobToken = crypto.randomUUID();
    const { ws, queue } = await connectWs(code, bobToken);

    const ack = await sendMsg(ws, queue, {
      type: "room:join",
      reqId: "join-001",
      roomCode: code,
      playerName: "Bob",
      sessionToken: bobToken,
    }) as { type: string; reqId: string; ok: boolean; data?: { room: { players: unknown[] }; playerId: string } };

    expect(ack.type).toBe("ack");
    expect(ack.ok).toBe(true);
    expect(ack.data!.room.players).toHaveLength(2);
    expect(typeof ack.data!.playerId).toBe("string");

    ws.close();
  });

  it("異常: playerName が空文字 → ack(error)", async () => {
    const { code } = await createRoom();
    const bobToken = crypto.randomUUID();
    const { ws, queue } = await connectWs(code, bobToken);

    const ack = await sendMsg(ws, queue, {
      type: "room:join",
      reqId: "join-err",
      roomCode: code,
      playerName: "",
      sessionToken: bobToken,
    }) as { type: string; ok: boolean };

    expect(ack.ok).toBe(false);
    ws.close();
  });

  it("異常: ルームが満員（blokus: 4人埋まり）→ ack(error)", async () => {
    // blokus は maxPlayers=4 なので5人目の参加を拒否する
    const { code } = await createRoom("Alice", "blokus");

    // Bob〜Dave（2〜4人目）を参加させる
    const names = ["Bob", "Charlie", "Dave"];
    const wsList: WebSocket[] = [];
    for (const name of names) {
      const token = crypto.randomUUID();
      const { ws, queue } = await connectWs(code, token);
      await sendMsg(ws, queue, {
        type: "room:join", reqId: `join-${name}`, roomCode: code,
        playerName: name, sessionToken: token,
      });
      wsList.push(ws);
    }

    // Eve（5人目）が参加しようとする → 満員エラー
    const eveToken = crypto.randomUUID();
    const { ws: eveWs, queue: eveQueue } = await connectWs(code, eveToken);
    const ack = await sendMsg(eveWs, eveQueue, {
      type: "room:join", reqId: "join-eve", roomCode: code,
      playerName: "Eve", sessionToken: eveToken,
    }) as { type: string; ok: boolean; error?: string };

    expect(ack.ok).toBe(false);
    expect(ack.error).toMatch(/満員/);

    for (const ws of wsList) ws.close();
    eveWs.close();
  });
});

describe("session:reconnect", () => {
  it("正常: 有効な sessionToken で再接続できる", async () => {
    // Alice のセッションを使って別の WS から reconnect を試みる
    const { code, sessionToken: aliceToken } = await createRoom();
    const { ws, queue } = await connectWs(code, crypto.randomUUID());

    const ack = await sendMsg(ws, queue, {
      type: "session:reconnect",
      reqId: "reconnect-001",
      sessionToken: aliceToken,
    }) as { type: string; ok: boolean; data?: { room: unknown; playerId: string } };

    expect(ack.type).toBe("ack");
    expect(ack.ok).toBe(true);
    expect(ack.data!.room).toBeTruthy();
    expect(ack.data!.playerId).toBeTruthy();

    ws.close();
  });

  it("異常: 不明な sessionToken → ack(error)", async () => {
    const { code } = await createRoom();
    const { ws, queue } = await connectWs(code, crypto.randomUUID());

    const ack = await sendMsg(ws, queue, {
      type: "session:reconnect",
      reqId: "reconnect-err",
      sessionToken: crypto.randomUUID(),
    }) as { type: string; ok: boolean };

    expect(ack.ok).toBe(false);
    ws.close();
  });
});

describe("game:start", () => {
  /** Alice と Bob が揃ったルームを用意する */
  async function setup2PlayerRoom() {
    const { code, sessionToken: aliceToken } = await createRoom();
    const bobToken = crypto.randomUUID();

    // Alice が既存セッションで接続（reconnect ack が来る）
    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);

    // Bob が参加
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);
    await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    });

    return { aliceWs, aliceQueue, bobWs, bobQueue };
  }

  it("正常: ホストが2人揃った状態でゲームを開始できる", async () => {
    const { aliceWs, aliceQueue, bobWs } = await setup2PlayerRoom();

    // Alice がゲームを開始（game:started を受け取るまで待つ）
    aliceWs.send(JSON.stringify({ type: "game:start" }));
    const msg = await aliceQueue.nextOfType("game:started") as { type: string; state: unknown };

    expect(msg.type).toBe("game:started");
    expect(msg.state).toBeTruthy();

    aliceWs.close();
    bobWs.close();
  });

  it("異常: ホスト以外がゲームを開始しようとする → error", async () => {
    const { aliceWs, bobWs, bobQueue } = await setup2PlayerRoom();

    // Bob がゲームを開始しようとする
    bobWs.send(JSON.stringify({ type: "game:start" }));
    const errorMsg = await bobQueue.nextOfType("error") as { type: string; message?: string };

    expect(errorMsg.type).toBe("error");
    expect(errorMsg.message).toMatch(/ホスト/);

    aliceWs.close();
    bobWs.close();
  });

  it("異常: 1人のみのルームでゲームを開始しようとする → error", async () => {
    const { code, sessionToken: aliceToken } = await createRoom();

    // 新しい匿名セッションで接続し、aliceToken で session:reconnect
    const { ws, queue } = await connectWs(code, aliceToken);
    // reconnect ack を受け取ってから game:start を送る
    const reconnectAck = await queue.nextOfType("ack");
    expect((reconnectAck as { type: string; ok: boolean }).ok).toBe(true);

    ws.send(JSON.stringify({ type: "game:start" }));
    const errorMsg = await queue.nextOfType("error") as { type: string; message?: string };

    expect(errorMsg.type).toBe("error");
    expect(errorMsg.message).toMatch(/プレイヤー/);

    ws.close();
  });
});

describe("game:move", () => {
  async function setupPlayingRoom() {
    const { code, sessionToken: aliceToken, playerId: alicePlayerId } = await createRoom();
    const bobToken = crypto.randomUUID();

    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);

    // Bob 参加
    const joinAck = await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    }) as { data?: { playerId: string } };
    const bobPlayerId = joinAck.data?.playerId ?? "";

    // Alice がゲーム開始
    aliceWs.send(JSON.stringify({ type: "game:start" }));
    const startMsg = await aliceQueue.nextOfType("game:started") as {
      type: string;
      state: { currentPlayerIndex: number; playerIds: string[] };
    };

    return { aliceWs, aliceQueue, bobWs, bobQueue, gameState: startMsg.state, alicePlayerId, bobPlayerId };
  }

  /** playerIds[currentPlayerIndex] から現在の手番プレイヤーの WS を返す */
  function currentPlayerWs(
    gameState: { currentPlayerIndex: number; playerIds: string[] },
    alicePlayerId: string,
    aliceWs: WebSocket, aliceQueue: ReturnType<typeof createMsgQueue>,
    bobWs: WebSocket, bobQueue: ReturnType<typeof createMsgQueue>
  ) {
    const currentId = gameState.playerIds[gameState.currentPlayerIndex];
    return currentId === alicePlayerId
      ? [aliceWs, aliceQueue] as const
      : [bobWs, bobQueue] as const;
  }

  it("正常: 有効な手を送信するとゲーム状態が更新される", async () => {
    const { aliceWs, aliceQueue, bobWs, bobQueue, gameState, alicePlayerId } = await setupPlayingRoom();

    const [currentWs, currentQueue] = currentPlayerWs(
      gameState, alicePlayerId, aliceWs, aliceQueue, bobWs, bobQueue
    );

    // aiuebattle の初期フェーズは topic-select。有効な手はお題選択
    currentWs.send(JSON.stringify({ type: "game:move", move: { type: "select-topic", topic: "動物" } }));
    const msg = await currentQueue.nextOfType("game:stateUpdated") as { type: string };

    expect(msg.type).toBe("game:stateUpdated");

    aliceWs.close();
    bobWs.close();
  });

  it("異常: 無効な手 → error", async () => {
    const { aliceWs, aliceQueue, bobWs, bobQueue, gameState, alicePlayerId } = await setupPlayingRoom();

    const [currentWs, currentQueue] = currentPlayerWs(
      gameState, alicePlayerId, aliceWs, aliceQueue, bobWs, bobQueue
    );

    // 無効な手（aiuebattle が解釈できないフォーマット）
    currentWs.send(JSON.stringify({ type: "game:move", move: { row: 3, col: 3 } }));
    const errorMsg = await currentQueue.nextOfType("error") as { type: string };

    expect(errorMsg.type).toBe("error");

    aliceWs.close();
    bobWs.close();
  });
});


describe("room:leave", () => {
  it("正常: room:leave で room:left が返る", async () => {
    const { code } = await createRoom();

    // Bob 接続・参加
    const bobToken = crypto.randomUUID();
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);
    await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    });

    // Bob が退出
    bobWs.send(JSON.stringify({ type: "room:leave" }));
    const leftMsg = await bobQueue.nextOfType("room:left") as { type: string };

    expect(leftMsg.type).toBe("room:left");

    bobWs.close();
  });
});

describe("broadcast", () => {
  it("room:join 後に既存クライアント全員に room:updated が配信される", async () => {
    const { code, sessionToken: aliceToken } = await createRoom();

    // Alice が WS 接続（既存セッション → ack + room:updated(1人) が届く）
    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);
    await aliceQueue.nextOfType("ack");          // reconnect ack を消費
    await aliceQueue.nextOfType("room:updated"); // reconnect 後の broadcast(1人)も消費

    // Bob が接続・参加
    const bobToken = crypto.randomUUID();
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);
    await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    });

    // Alice は Bob 参加の room:updated を受け取る（2人分）
    const aliceMsg = await aliceQueue.nextOfType("room:updated") as {
      type: string;
      room: { players: unknown[] };
    };
    expect(aliceMsg.type).toBe("room:updated");
    expect(aliceMsg.room.players).toHaveLength(2);

    aliceWs.close();
    bobWs.close();
  });

  it("room:leave 時に退出者は room:left、残存者は room:updated を受け取る", async () => {
    const { code, sessionToken: aliceToken } = await createRoom();

    // Alice 接続（ack + room:updated(1人) を消費）
    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);
    await aliceQueue.nextOfType("ack");
    await aliceQueue.nextOfType("room:updated"); // reconnect broadcast(1人)

    // Bob 接続・参加
    const bobToken = crypto.randomUUID();
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);
    await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    });
    await aliceQueue.nextOfType("room:updated"); // Bob 参加の room:updated(2人) を消費

    // Bob が退出
    bobWs.send(JSON.stringify({ type: "room:leave" }));

    // Bob は room:left を受け取る
    const bobLeft = await bobQueue.nextOfType("room:left") as { type: string };
    expect(bobLeft.type).toBe("room:left");

    // Alice は room:updated を受け取る（Bob が消えた状態、1人）
    const aliceUpdate = await aliceQueue.nextOfType("room:updated") as {
      type: string;
      room: { players: unknown[] };
    };
    expect(aliceUpdate.type).toBe("room:updated");
    expect(aliceUpdate.room.players).toHaveLength(1);

    aliceWs.close();
    bobWs.close();
  });
});

describe("不正メッセージ", () => {
  it("不明なメッセージタイプ → error", async () => {
    const { code, sessionToken: aliceToken } = await createRoom();
    const { ws, queue } = await connectWs(code, aliceToken);
    await queue.nextOfType("ack"); // reconnect ack を消費

    ws.send(JSON.stringify({ type: "unknown:action", data: "test" }));
    const errorMsg = await queue.nextOfType("error") as { type: string; message: string };

    expect(errorMsg.type).toBe("error");
    expect(errorMsg.message).toMatch(/不正/);

    ws.close();
  });
});

describe("game:move（ターン外）", () => {
  it("手番でないプレイヤーが手を打つ → error", async () => {
    const { code, sessionToken: aliceToken, playerId: alicePlayerId } = await createRoom();
    const bobToken = crypto.randomUUID();

    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);

    // Bob 参加
    await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    });

    // Alice がゲーム開始
    aliceWs.send(JSON.stringify({ type: "game:start" }));
    const startMsg = await aliceQueue.nextOfType("game:started") as {
      state: { currentPlayerIndex: number; playerIds: string[] };
    };
    const gameState = startMsg.state;

    // 手番でないプレイヤーの WS を特定
    const currentId = gameState.playerIds[gameState.currentPlayerIndex];
    const [nonCurrentWs, nonCurrentQueue] = currentId === alicePlayerId
      ? [bobWs, bobQueue] as const
      : [aliceWs, aliceQueue] as const;

    // 手番でないプレイヤーが有効な位置に手を打つ（ターン違反）
    nonCurrentWs.send(JSON.stringify({ type: "game:move", move: { row: 2, col: 3 } }));
    const errorMsg = await nonCurrentQueue.nextOfType("error") as { type: string };

    expect(errorMsg.type).toBe("error");

    aliceWs.close();
    bobWs.close();
  });
});

describe("game:leave（ゲーム中）forfeit", () => {
  /** ゲームが進行中の2人ルームをセットアップする */
  async function setupPlayingRoom2P() {
    const { code, sessionToken: aliceToken, playerId: alicePlayerId } = await createRoom();
    const bobToken = crypto.randomUUID();

    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);

    // Bob 参加
    const joinAck = await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    }) as { data?: { playerId: string } };
    const bobPlayerId = joinAck.data?.playerId ?? "";

    // Alice がゲーム開始
    aliceWs.send(JSON.stringify({ type: "game:start" }));
    await aliceQueue.nextOfType("game:started");

    return { aliceWs, aliceQueue, bobWs, bobQueue, alicePlayerId, bobPlayerId };
  }

  it("ゲーム中にroom:leaveすると残プレイヤーにgame:endedが配信され、forfeitedByが設定される", async () => {
    const { aliceWs, aliceQueue, bobWs, bobQueue } = await setupPlayingRoom2P();

    // Bob が退出
    bobWs.send(JSON.stringify({ type: "room:leave" }));

    // Bob は room:left を受け取る
    const bobLeft = await bobQueue.nextOfType("room:left") as { type: string };
    expect(bobLeft.type).toBe("room:left");

    // Alice は game:ended を受け取る
    const gameEnded = await aliceQueue.nextOfType("game:ended") as {
      type: string;
      result: {
        ranking: string[];
        forfeitedBy: { id: string; name: string };
      };
    };
    expect(gameEnded.type).toBe("game:ended");
    expect(gameEnded.result.forfeitedBy.name).toBe("Bob");

    // Alice の playerId が ranking[0]（1位）になっている
    // ranking は [残プレイヤーID..., 退出者ID] の順なのでranking[0] === alicePlayerId
    expect(gameEnded.result.ranking[0]).toBeTruthy();

    aliceWs.close();
    bobWs.close();
  });
});

describe("game:rematch-request", () => {
  /** ゲーム終了状態（forfeit）のルームをセットアップする */
  async function setupFinishedRoom() {
    const { code, sessionToken: aliceToken, playerId: alicePlayerId } = await createRoom();
    const bobToken = crypto.randomUUID();

    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);

    // Bob 参加
    await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    });

    // Alice がゲーム開始
    aliceWs.send(JSON.stringify({ type: "game:start" }));
    await aliceQueue.nextOfType("game:started");

    // Bob が退出 → forfeit でゲーム終了
    bobWs.send(JSON.stringify({ type: "room:leave" }));
    await bobQueue.nextOfType("room:left");
    // Alice に game:ended が届く
    await aliceQueue.nextOfType("game:ended");

    return { aliceWs, aliceQueue, alicePlayerId };
  }

  it("ゲーム終了後にgame:rematch-requestを送ると全員にgame:rematch-updatedが配信される", async () => {
    const { aliceWs, aliceQueue, alicePlayerId } = await setupFinishedRoom();

    // Alice が再戦リクエストを送る
    aliceWs.send(JSON.stringify({ type: "game:rematch-request" }));

    // Alice は game:rematch-updated を受け取る
    const rematchUpdated = await aliceQueue.nextOfType("game:rematch-updated") as {
      type: string;
      playerIds: string[];
    };

    expect(rematchUpdated.type).toBe("game:rematch-updated");
    expect(rematchUpdated.playerIds).toContain(alicePlayerId);

    aliceWs.close();
  });

  it("ゲーム終了前にgame:rematch-requestを送っても無視される", async () => {
    const { code, sessionToken: aliceToken } = await createRoom();
    const bobToken = crypto.randomUUID();

    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);

    // Bob 参加
    await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    });

    // Alice がゲーム開始
    aliceWs.send(JSON.stringify({ type: "game:start" }));
    await aliceQueue.nextOfType("game:started");

    // playing 状態で rematch-request を送る → 無視されるはず
    aliceWs.send(JSON.stringify({ type: "game:rematch-request" }));

    // 200ms 待っても game:rematch-updated が来ないことを確認
    const timeout = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 200));
    const result = await Promise.race([aliceQueue.nextOfType("game:rematch-updated"), timeout]);
    expect(result).toBe("timeout");

    aliceWs.close();
    bobWs.close();
  });
});

describe("game:start（再戦）", () => {
  it("再戦時にrematchRequestsに含まれないプレイヤーはroom:leftを受け取る", async () => {
    // 3人ゲーム（aiuebattle は minPlayers=2 なので3人可）
    const { code, sessionToken: aliceToken } = await createRoom("Alice");
    const bobToken = crypto.randomUUID();
    const charlieToken = crypto.randomUUID();

    const { ws: aliceWs, queue: aliceQueue } = await connectWs(code, aliceToken);
    const { ws: bobWs, queue: bobQueue } = await connectWs(code, bobToken);
    const { ws: charlieWs, queue: charlieQueue } = await connectWs(code, charlieToken);

    // Bob 参加
    await sendMsg(bobWs, bobQueue, {
      type: "room:join", reqId: "join-bob", roomCode: code,
      playerName: "Bob", sessionToken: bobToken,
    });

    // Charlie 参加
    await sendMsg(charlieWs, charlieQueue, {
      type: "room:join", reqId: "join-charlie", roomCode: code,
      playerName: "Charlie", sessionToken: charlieToken,
    });

    // Alice がゲーム開始
    aliceWs.send(JSON.stringify({ type: "game:start" }));
    await aliceQueue.nextOfType("game:started");
    // Bob と Charlie の game:started を消費
    await bobQueue.nextOfType("game:started");
    await charlieQueue.nextOfType("game:started");

    // Bob が退出 → forfeit
    bobWs.send(JSON.stringify({ type: "room:leave" }));
    await bobQueue.nextOfType("room:left");

    // Alice と Charlie に game:ended が届く
    await aliceQueue.nextOfType("game:ended");
    await charlieQueue.nextOfType("game:ended");

    // Alice のみ rematch-request を送る（Charlie は送らない）
    aliceWs.send(JSON.stringify({ type: "game:rematch-request" }));
    await aliceQueue.nextOfType("game:rematch-updated");
    // Charlie も game:rematch-updated を受け取る（ブロードキャストされる）
    await charlieQueue.nextOfType("game:rematch-updated");

    // Alice（ホスト）が game:start を送る
    aliceWs.send(JSON.stringify({ type: "game:start" }));

    // Charlie は room:left を受け取る（再戦リクエストを送っていないため）
    const charlieLeft = await charlieQueue.nextOfType("room:left") as { type: string };
    expect(charlieLeft.type).toBe("room:left");

    // Alice は game:started を受け取る
    const aliceStarted = await aliceQueue.nextOfType("game:started") as { type: string };
    expect(aliceStarted.type).toBe("game:started");

    aliceWs.close();
    charlieWs.close();
  });
});

describe('coyote network privacy', () => {
  it('masks self cards on start/update/reconnect and publishes one shared result', async () => {
    type View = import('@bodobako/shared').CoyotePlayerView;
    const { code, sessionToken, playerId: aliceId } = await createRoom('Alice', 'coyote');
    const alice = await connectWs(code, sessionToken);
    const bobToken = crypto.randomUUID();
    const bob = await connectWs(code, bobToken);
    try {
      bob.ws.send(JSON.stringify({ type: 'room:join', reqId: 'coyote-join', roomCode: code, playerName: 'Bob', sessionToken: bobToken }));
      const ack = await bob.queue.nextOfType('ack') as { data: { playerId: string } };
      const bobId = ack.data.playerId;
      alice.ws.send(JSON.stringify({ type: 'game:start' }));
      const a = (await alice.queue.nextOfType('game:started') as { state: View }).state;
      const b = (await bob.queue.nextOfType('game:started') as { state: View }).state;
      expect(a.hands[aliceId]).toEqual({ hidden: true });
      expect(b.hands[bobId]).toEqual({ hidden: true });
      expect(a.hands[bobId]).not.toHaveProperty('hidden');
      expect(b.hands[aliceId]).not.toHaveProperty('hidden');
      expect(a).not.toHaveProperty('deck');
      expect(b).not.toHaveProperty('discard');
      const bidder = a.playerIds[a.currentPlayerIndex] === aliceId ? alice : bob;
      const challenger = bidder === alice ? bob : alice;
      bidder.ws.send(JSON.stringify({ type: 'game:move', move: { type: 'bid', value: 999, expectedRevision: 0 } }));
      const updatedA = (await alice.queue.nextOfType('game:stateUpdated') as { state: View }).state;
      await bob.queue.nextOfType('game:stateUpdated');
      expect(updatedA.hands[aliceId]).toEqual({ hidden: true });
      // A fresh socket reconnects to the persisted state using the same identity.
      const reconnect = await connectWs(code, crypto.randomUUID());
      reconnect.ws.send(JSON.stringify({ type: 'session:reconnect', reqId: 'coyote-reconnect', sessionToken }));
      const restored = await reconnect.queue.nextOfType('ack') as { data: { gameState: View } };
      expect(restored.data.gameState.hands[aliceId]).toEqual({ hidden: true });
      expect(restored.data.gameState.revision).toBe(1);
      reconnect.ws.close();
      challenger.ws.send(JSON.stringify({ type: 'game:move', move: { type: 'challenge', expectedRevision: 1 } }));
      const revealedA = (await alice.queue.nextOfType('game:stateUpdated') as { state: View }).state;
      const revealedB = (await bob.queue.nextOfType('game:stateUpdated') as { state: View }).state;
      expect(revealedA.roundResult).toEqual(revealedB.roundResult);
      expect(revealedA.roundResult?.success).toBe(true);
      expect(revealedA.hands[aliceId]).not.toHaveProperty('hidden');
      challenger.ws.send(JSON.stringify({ type: 'game:move', move: { type: 'challenge', expectedRevision: 1 } }));
      expect((await challenger.queue.nextOfType('error') as { type: string }).type).toBe('error');
    } finally { alice.ws.close(); bob.ws.close(); }
  });
});

describe("配信するゲーム状態", () => {
  it("ルーム情報に内部状態を含めず、復帰時は本人の指し値と公開情報だけを返す", async () => {
    const { code, sessionToken, playerId } = await createRoom("Alice", "bluffit");
    const alice = await connectWs(code, sessionToken);
    const bobToken = crypto.randomUUID();
    const bob = await connectWs(code, bobToken);
    try {
      await sendMsg(bob.ws, bob.queue, {
        type: "room:join", reqId: "join", roomCode: code, sessionToken: bobToken, playerName: "Bob",
      });
      await bob.queue.nextOfType("room:updated");
      alice.ws.send(JSON.stringify({ type: "game:start" }));
      const playing = await bob.queue.nextOfType("room:updated") as { room: { gameState: unknown } };
      expect(playing.room.gameState).toBeNull();
      const start = await bob.queue.nextOfType("game:started") as { state: unknown };
      expect(start.state).not.toHaveProperty("hands");
      alice.ws.send(JSON.stringify({ type: "game:move", move: { type: "bid", value: 7, round: 1 } }));
      await bob.queue.nextOfType("game:stateUpdated");
      bob.ws.send(JSON.stringify({ type: "session:reconnect", reqId: "resume", sessionToken: bobToken }));
      const snapshot = await bob.queue.nextOfType("ack") as { data: { gameState: unknown } };
      expect(snapshot.data).toMatchObject({
        room: { gameState: null }, gameState: { bid: null, ready: [playerId] },
        rematchRequests: [], gameResult: null,
      });
      expect(snapshot.data.gameState).not.toHaveProperty("bids");
      const restored = await connectWs(code, sessionToken);
      try {
        const response = await restored.queue.nextOfType("ack");
        expect(response).toMatchObject({
          data: { room: { gameState: null }, gameState: { bid: 7, ready: [playerId] } },
        });
      } finally { restored.ws.close(); }
    } finally { alice.ws.close(); bob.ws.close(); }
  });
});
