import { env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getGameDefinition, quacks, type GamePlayerView, type GameSync, type RoomInfo } from "@bodobako/shared";
import { connectWs, createRoom, sendMsg } from "./roomHarness";

declare module "cloudflare:test" {
  interface ProvidedEnv {
    ROOM_SESSION: DurableObjectNamespace;
  }
}

type Connection = Awaited<ReturnType<typeof connectWs>>;
const connections: Connection[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const { ws } of connections.splice(0)) {
    if (ws.readyState === WebSocket.OPEN) ws.close();
  }
});

async function waitingRoom(count: number, gameId = "bluffit") {
  const { code, sessionToken, playerId } = await createRoom("Host", gameId);
  const stub = env.ROOM_SESSION.get(env.ROOM_SESSION.idFromName(code));
  async function connect(token: string) {
    const socket = await connectWs(code, token);
    connections.push(socket);
    return socket;
  }
  const host = await connect(sessionToken);
  await host.queue.nextOfType("room:updated");
  const seats = [{ ...host, token: sessionToken, id: playerId }];
  for (let i = 1; i < count; i++) {
    const token = crypto.randomUUID();
    const seat = await connect(token);
    const ack = await sendMsg(seat.ws, seat.queue, {
      type: "room:join", reqId: String(i), roomCode: code, playerName: `Guest ${i}`, sessionToken: token,
    }) as { data: { playerId: string } };
    seats.push({ ...seat, token, id: ack.data.playerId });
    for (const entry of seats) await entry.queue.nextOfType("room:updated");
  }
  const deadlines = () => runInDurableObject(stub, async (_, state) => ({
    pending: (await state.storage.get<{ pendingRemovals: Record<string, number> }>("room"))?.pendingRemovals,
    alarm: await state.storage.getAlarm(),
  }));
  return { code, seats, connect, stub, deadlines };
}

describe("接続とルームの寿命", () => {
  it("旧形式の進行中ルームを復元した時点で、次の休眠に備えて対戦IDを保存する", async () => {
    const code = crypto.randomUUID().toUpperCase();
    const token = crypto.randomUUID();
    const stub = env.ROOM_SESSION.get(env.ROOM_SESSION.idFromName(code));
    const gameState = getGameDefinition("bluffit").createInitialState(["a", "b"], "a");
    await runInDurableObject(stub, async (_, state) => {
      await state.storage.put("room", {
        code, gameId: "bluffit", hostId: "a", status: "playing", gameState, gameResult: null,
        players: [{ id: "a", name: "Host" }, { id: "b", name: "Guest" }],
        sessions: { [token]: "a", [crypto.randomUUID()]: "b" }, pendingRemovals: {}, rematchRequests: [],
      });
    });
    const host = await connectWs(code, token);
    connections.push(host);
    const { data } = await host.queue.nextOfType("ack") as { data: { sync: GameSync } };
    expect(data.sync).toEqual({ gameInstanceId: expect.any(String), revision: 0 });
    const saved = await runInDurableObject(stub, async (_, state) =>
      state.storage.get<{ gameState: unknown; sync?: GameSync }>("room"));
    expect(saved?.gameState).toEqual(gameState);
    expect(saved?.sync).toEqual(data.sync);
    host.ws.send(JSON.stringify({ type: "game:move", move: { type: "bid", round: 1, value: 4 } }));
    expect(await host.queue.nextOfType("game:stateUpdated")).toMatchObject({ sync: { ...data.sync, revision: 1 } });
  });

  it("待機中にホストが退出しても最初の参加者が開始できる", async () => {
    const { seats: [host, next] } = await waitingRoom(3);
    host.ws.send(JSON.stringify({ type: "room:leave" }));
    const { room } = await next.queue.nextOfType("room:updated") as { room: RoomInfo };
    expect(room.hostId).toBe(next.id);
    next.ws.send(JSON.stringify({ type: "game:start" }));
    await next.queue.nextOfType("game:started");
  });

  it("同じセッションの旧接続を閉じても、新しい接続を退出予約しない", async () => {
    const { seats: [host], connect, deadlines } = await waitingRoom(2);
    const replacement = await connect(host.token);
    await replacement.queue.nextOfType("room:updated");
    host.ws.close();
    // 後続の往復を待って、旧接続の close が処理された後に確認する。
    replacement.ws.send(JSON.stringify({ type: "game:start" }));
    await replacement.queue.nextOfType("game:started");
    expect(await deadlines()).toEqual({ pending: {}, alarm: null });
  });

  it("2人の切断期限を早い順に処理し、猶予中の復帰で残りの予約を取り消す", async () => {
    const { seats: [host, second, third], stub, connect, deadlines } = await waitingRoom(3);
    host.ws.close();
    await expect.poll(async () => (await deadlines()).pending?.[host.id]).toBeTypeOf("number");
    const first = (await deadlines()).pending![host.id];
    const clock = vi.spyOn(Date, "now").mockReturnValue(first - 20_000);
    second.ws.close();
    await expect.poll(async () => (await deadlines()).pending?.[second.id]).toBeTypeOf("number");
    const both = await deadlines();
    expect(both.pending![second.id]).toBeGreaterThan(first);
    expect(both.alarm).toBe(first);
    clock.mockReturnValue(first + 1);
    await runDurableObjectAlarm(stub);
    const { room } = await third.queue.nextOfType("room:updated") as { room: RoomInfo };
    expect(room.players.map(p => p.id)).toEqual([second.id, third.id]);
    expect(room.hostId).toBe(third.id);
    expect((await deadlines()).alarm).toBe(both.pending![second.id]);
    const restored = await connect(second.token);
    await restored.queue.nextOfType("ack");
    expect(await deadlines()).toEqual({ pending: {}, alarm: null });
  });

  it("同じ接続の重複参加と開始の二重送信で席や対戦が増えない", async () => {
    const { code, seats: [host, guest] } = await waitingRoom(2);
    const ack = await sendMsg(guest.ws, guest.queue, {
      type: "room:join", reqId: "again", roomCode: code, playerName: "Guest 1", sessionToken: guest.token,
    }) as { data: { room: RoomInfo; playerId: string } };
    expect(ack.data.playerId).toBe(guest.id);
    expect(ack.data.room.players).toHaveLength(2);
    host.ws.send(JSON.stringify({ type: "game:start" }));
    await host.queue.nextOfType("game:started");
    host.ws.send(JSON.stringify({ type: "game:start" }));
    expect(await host.queue.next()).toMatchObject({ type: "error" });
  });

  it("対戦中の切断期限で退出を確定し、復帰時にも当時の名前と結果を残す", async () => {
    const { seats: [host, next, guest], stub, connect, deadlines } = await waitingRoom(3);
    host.ws.send(JSON.stringify({ type: "game:start" }));
    const start = await next.queue.nextOfType("game:started") as { sync: unknown };
    host.ws.close();
    await expect.poll(async () => (await deadlines()).pending?.[host.id]).toBeTypeOf("number");
    vi.spyOn(Date, "now").mockReturnValue((await deadlines()).pending![host.id] + 1);
    await runDurableObjectAlarm(stub);
    const result = {
      reason: "退出", ranking: [next.id, guest.id, host.id],
      forfeitedBy: { name: "Host", id: host.id },
    };
    expect(await next.queue.nextOfType("game:ended")).toMatchObject({ result });
    expect(await next.queue.nextOfType("room:updated")).toMatchObject({
      room: { hostId: next.id, status: "finished" },
    });
    const restored = await connect(next.token);
    expect(await restored.queue.nextOfType("ack")).toMatchObject({
      data: {
        sync: start.sync, gameResult: result,
        resultPlayers: [{ name: "Host" }, { name: "Guest 1" }, { name: "Guest 2" }],
        room: { players: [{ id: next.id }, { id: guest.id }] },
      },
    });
    expect(await deadlines()).toEqual({ pending: {}, alarm: null });
  });

  it("再戦希望者が不足している間は退出させず、揃えば希望者だけで新しい対戦を始める", async () => {
    const { seats: [host, second, third, fourth], connect } = await waitingRoom(4);
    host.ws.send(JSON.stringify({ type: "game:start" }));
    const start = await host.queue.nextOfType("game:started") as { sync: { gameInstanceId: string } };
    second.ws.send(JSON.stringify({ type: "room:leave" }));
    await host.queue.nextOfType("game:ended");
    host.ws.send(JSON.stringify({ type: "game:rematch-request" }));
    await host.queue.nextOfType("game:rematch-updated");
    host.ws.send(JSON.stringify({ type: "game:start" }));
    expect(await host.queue.next()).toMatchObject({ type: "error", message: "プレイヤーが足りません" });
    third.ws.send(JSON.stringify({ type: "game:rematch-request" }));
    await host.queue.nextOfType("game:rematch-updated");
    host.ws.send(JSON.stringify({ type: "game:start" }));
    const next = await host.queue.nextOfType("game:started") as { sync: { gameInstanceId: string } };
    expect(next.sync.gameInstanceId).not.toEqual(start.sync.gameInstanceId);
    expect(await fourth.queue.nextOfType("room:left")).toMatchObject({ type: "room:left" });
    const restored = await connect(third.token);
    expect(await restored.queue.nextOfType("ack")).toMatchObject({
      data: {
        sync: { ...next.sync, revision: 0 }, gameResult: null, resultPlayers: null, rematchRequests: [],
        room: { status: "playing", players: [{ id: host.id }, { id: third.id }] },
      },
    });
  });

  it("あいうえバトルの未公開文字を更新・自動復帰と明示的な復帰で他の席に渡さない", async () => {
    const { seats, connect } = await waitingRoom(2, "aiuebattle");
    seats[0].ws.send(JSON.stringify({ type: "game:start" }));
    const { state } = await seats[0].queue.nextOfType("game:started") as { state: { topicSelectorId: string } };
    const selector = seats.find(s => s.id === state.topicSelectorId)!;
    const other = seats.find(s => s !== selector)!;
    selector.ws.send(JSON.stringify({ type: "game:move", move: { type: "select-topic", topic: "動物" } }));
    for (const seat of seats) await seat.queue.nextOfType("game:stateUpdated");
    selector.ws.send(JSON.stringify({ type: "game:move", move: { type: "submit-word", word: ["ね", "こ"] } }));
    const mask = { words: { [selector.id]: Array(7).fill("?") } };
    expect(await selector.queue.next()).toMatchObject({ state: { words: { [selector.id]: ["ね", "こ", "×", "×", "×", "×", "×"] } } });
    expect(await other.queue.next()).toMatchObject({ state: mask });
    const again = await connect(other.token);
    const expected = { data: { room: { gameState: null }, gameState: mask } };
    expect(await again.queue.nextOfType("ack")).toMatchObject(expected);
    again.ws.send(JSON.stringify({ type: "session:reconnect", sessionToken: other.token, reqId: "again" }));
    expect(await again.queue.nextOfType("ack")).toMatchObject(expected);
  });

  it("クアックサルバーの伏せた判断、29秒での復帰、30秒の失効と再戦を切り分ける", async () => {
    type View = GamePlayerView<"quacks">;
    type Update = { state: View; sync: GameSync };
    const { seats, connect, deadlines, stub } = await waitingRoom(3, "quacks");
    const [host, guest, third] = seats;
    const read = (type: string) => Promise.all(seats.map(async s => await s.queue.nextOfType(type) as Update));
    host.ws.send(JSON.stringify({ type: "game:start" }));
    const start = await read("game:started");
    const initial = start[0].state;
    const setup = JSON.stringify({ type: "game:move", move: {
      ...initial.ticket, type: "start", settings: { ...quacks.defaults, simultaneous: true },
    } });
    guest.ws.send(setup);
    expect(await guest.queue.next()).toMatchObject({ type: "error", message: "その操作はできません" });
    host.ws.send(setup);
    let updates = await read("game:stateUpdated");
    // カードは実際にシャッフルし、各席が本人に提示された選択だけで第1合図まで進む。
    for (let i = 0; updates[0].state.board.phase !== "signal" && i < 12; i++) {
      const actor = updates.findIndex(u => u.state.ticket);
      const { prompt, ticket } = updates[actor].state;
      const choice = prompt!.options.find(o => o.key === "pass") ?? prompt!.options[0];
      seats[actor].ws.send(JSON.stringify({ type:"game:move", move:{ ...ticket, type:"choose", choice:choice.key } }));
      updates = await read("game:stateUpdated");
    }
    expect(updates[0].state.board.phase).toBe("signal");
    const draw = JSON.stringify({ type:"game:move", move:{ ...updates[1].state.ticket, type:"choose", choice:"draw" } });
    guest.ws.send(draw);
    guest.ws.send(draw);
    const submitted = await read("game:stateUpdated");
    expect(await guest.queue.next()).toMatchObject({ type:"error", message:"すでに確定しました" });
    expect(submitted[0].state.submitted).toBeNull();
    expect(submitted[0].state.seats.find(s => s.id === guest.id)?.committed).toBe(true);
    expect(submitted[0].state.board.events).toEqual(updates[0].state.board.events);
    expect(Object.keys(submitted[0].state).sort()).toEqual(["board","candidates","prompt","seats","submitted","ticket"]);
    expect(submitted[1].state.submitted).toEqual({type:"choose",choice:"draw"});
    guest.ws.close();
    const pending = await host.queue.nextOfType("room:updated") as {room:RoomInfo};
    expect(pending.room.reconnectingPlayerIds).toEqual([guest.id]);
    const first = (await deadlines()).pending![guest.id];
    const now = vi.spyOn(Date, "now").mockReturnValue(first - 1000);
    const again = await connect(guest.token);
    const ack = await again.queue.nextOfType("ack") as {data:{gameState:View;sync:GameSync}};
    expect(ack.data.gameState.submitted).toEqual({type:"choose",choice:"draw"});
    expect(ack.data.gameState.ticket).toBeNull();
    expect(ack.data.sync).toEqual(submitted[1].sync);
    expect(await host.queue.nextOfType("room:updated")).toMatchObject({room:{reconnectingPlayerIds:[]}});
    again.ws.close();
    await host.queue.nextOfType("room:updated");
    const deadline = (await deadlines()).pending![guest.id];
    now.mockReturnValue(deadline);
    await runDurableObjectAlarm(stub);
    expect(await host.queue.nextOfType("game:ended")).toMatchObject({result:{ranking:null,forfeitedBy:{id:guest.id}}});
    host.ws.send(setup);
    expect(await host.queue.nextOfType("error")).toMatchObject({message:"ゲームが進行中ではありません"});
    host.ws.send(JSON.stringify({type:"game:start"}));
    expect(await host.queue.nextOfType("error")).toMatchObject({message:"プレイヤーが足りません"});
    host.ws.send(JSON.stringify({type:"game:rematch-request"}));
    await host.queue.nextOfType("game:rematch-updated");
    third.ws.send(JSON.stringify({type:"game:rematch-request"}));
    await host.queue.nextOfType("game:rematch-updated");
    host.ws.send(JSON.stringify({type:"game:start"}));
    const next = await host.queue.nextOfType("game:started") as Update;
    expect(next.state.board.matchId).not.toBe(initial.board.matchId);
    expect(next.state.board).toMatchObject({phase:"setup",history:[],events:[],settings:quacks.defaults});
    expect(next.state.seats.map(p => p.bagSize)).toEqual([9,9]);
    host.ws.send(setup);
    expect(await host.queue.next()).toMatchObject({type:"error",message:"局面が変わりました"});
  });

  it("タイムボムの配札と切断は本人向けにだけ配信し、二重送信や復帰では手を進めない", async () => {
    type Update = { state: GamePlayerView<"time-bomb">; sync: GameSync };
    const { seats, connect } = await waitingRoom(3, "time-bomb");
    const [host, guest] = seats;
    host.ws.send(JSON.stringify({ type: "game:start" }));
    const started = await Promise.all(seats.map(async seat => {
      expect(await seat.queue.next()).toMatchObject({ type: "room:updated", room: { gameState: null } });
      return await seat.queue.nextOfType("game:started") as Update;
    }));
    const { matchId } = started[0].state.board;
    const deal = JSON.stringify({ type: "game:move", move: { type: "deal", matchId, includeSpy: true } });
    guest.ws.send(deal);
    expect(await guest.queue.next()).toMatchObject({ type: "error" });
    host.ws.send(deal);
    const dealt = await Promise.all(seats.map(async seat => {
      const { state, sync } = await seat.queue.nextOfType("game:stateUpdated") as Update;
      expect(sync.revision).toBe(1);
      expect(state.board.includeSpy).toBe(true);
      for (const s of state.seats) {
        expect(s.role !== null).toBe(s.id === seat.id);
        expect(s.wires).toEqual(Array(5).fill(null));
      }
      return state;
    }));
    host.ws.send(deal);
    expect(await host.queue.next()).toMatchObject({ type: "error" });
    const cutter = seats.find(s => s.id === dealt[0].board.cutterId)!;
    // 次の手番を確認するため、本人がBOOMを持っていないと分かる席を選ぶ。
    const target = seats.find((s, i) => s !== cutter && dealt[i].myCounts?.boom === 0)!;
    const cut = JSON.stringify({
      type: "game:move", move: { type: "cut", matchId, turn: 1, targetId: target.id, position: 2 },
    });
    target.ws.send(cut);
    expect(await target.queue.next()).toMatchObject({ type: "error" });
    cutter.ws.send(cut);
    cutter.ws.send(cut);
    const updates = await Promise.all(seats.map(async s => await s.queue.nextOfType("game:stateUpdated") as Update));
    expect(await cutter.queue.next()).toMatchObject({ type: "error" });
    for (const [i, { state, sync }] of updates.entries()) {
      expect(sync.revision).toBe(2);
      expect(state.board).toMatchObject({ cutterId: target.id, cutsThisRound: 1, defused: expect.any(Number) });
      expect(state.board.history).toHaveLength(1);
      const publicWire = state.board.history[0].wire;
      const expected = structuredClone(dealt[i]);
      expected.board = state.board;
      expected.seats.find(s => s.id === target.id)!.wires[1] = publicWire;
      if (seats[i] === target) expected.myCounts![publicWire]--;
      expect(state).toEqual(expected);
      const again = await connect(seats[i].token);
      expect(await again.queue.nextOfType("ack")).toMatchObject({
        data: { sync, room: { gameState: null }, gameState: state },
      });
    }
  });
});
