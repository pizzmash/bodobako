import { env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import type { GameCpu, GameDefinition, GameSync, RoomInfo, RoomSnapshot } from "@bodobako/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectWs, createRoom, sendMsg } from "./roomHarness";

// テスト用の独立した定義。実ゲームの登録や本番の Worker には一切追加しない。
vi.mock("@bodobako/shared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@bodobako/shared")>();
  return { ...actual, getGameDefinition: (id: string) => id === "cpu-test" ? game : actual.getGameDefinition(id) };
});

type Move = { type: "submit"; value: number } | { type: "timeout" };
type State = { ids: string[]; secrets: Record<string, number>; submitted: string[]; deadline: number | null };
type View = { id: string; value: number; submitted: string[] };
let game: GameDefinition<State, Move, View>;
let cpu: GameCpu<View, Move>;
type Socket = Awaited<ReturnType<typeof connectWs>>;
const sockets: Socket[] = [];

beforeEach(() => {
  cpu = {
    maxSeats: 2,
    canAct: (view, id) => !view.submitted.includes(id),
    chooseMove: (view) => ({ type: "submit", value: view.value }),
  };
  game = {
    id: "cpu-test", name: "同時提出テスト", description: "各席に指定した数を1度ずつ提出", minPlayers: 2, maxPlayers: 3,
    cpu,
    createInitialState: (ids) => ({
      ids, secrets: Object.fromEntries(ids.map((id, i) => [id, i + 1])), submitted: [], deadline: null,
    }),
    getCurrentPlayerId: () => "",
    getPlayerView: (state, id) => ({ id, value: state.secrets[id], submitted: state.submitted }),
    parseMove(raw) {
      const move = raw as Partial<Move> | null;
      return move?.type === "submit" && typeof move.value === "number" ? { type: "submit", value: move.value } : null;
    },
    validateMove: (state, move, id) =>
      move.type === "submit" && move.value === state.secrets[id] && !state.submitted.includes(id),
    applyMove: (state, move, id) => ({
      ...state, submitted: move.type === "timeout" ? state.ids : [...state.submitted, id],
    }),
    getStatus: (state) => state.submitted.length === state.ids.length ? "finished" : "playing",
    getRanking: (state) => state.submitted,
    getTimer: (state) => state.deadline === null ? null : { at: state.deadline, move: { type: "timeout" } },
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const socket of sockets.splice(0)) {
    if (socket.ws.readyState === WebSocket.OPEN) socket.ws.close();
  }
});

async function waitingRoom(gameId = "cpu-test") {
  const { code, sessionToken, playerId } = await createRoom("Host", gameId);
  const stub = env.ROOM_SESSION.get(env.ROOM_SESSION.idFromName(code));
  async function connect(token: string) {
    const socket = await connectWs(code, token);
    sockets.push(socket);
    return socket;
  }
  const host = await connect(sessionToken);
  const initial = await updated(host);
  async function join() {
    const token = crypto.randomUUID();
    const guest = await connect(token);
    const ack = await sendMsg(guest.ws, guest.queue, {
      type: "room:join", reqId: "join", roomCode: code, playerName: "CPU 1", sessionToken: token, kind: "cpu",
    }) as { ok: boolean; data: RoomSnapshot; error?: string };
    return { ...guest, token, ack };
  }
  async function setCount(count: number) {
    send(host, { type: "room:set-cpu-count", count });
    return updated(host);
  }
  const alarmAt = () => runInDurableObject(stub, (_, state) => state.storage.getAlarm());
  return { code, sessionToken, playerId, stub, connect, host, initial, join, setCount, alarmAt };
}

function send(s: Socket, message: unknown) {
  s.ws.send(JSON.stringify(message));
}
async function updated(s: Socket) {
  const msg = await s.queue.nextOfType("room:updated") as { room: RoomInfo };
  return msg.room;
}
function frame(s: Socket, type = "game:stateUpdated") {
  return s.queue.nextOfType(type) as Promise<{ state: View; sync: GameSync }>;
}

describe("CPUの席と対戦", () => {
  it("ホストの希望総数に従い、同じ指定では増やさず、最後のCPUから外す", async () => {
    const { host, initial, setCount } = await waitingRoom();
    expect(initial.maxCpuSeats).toBe(2);
    const pair = await setCount(2);
    expect(pair.players.slice(1)).toEqual([
      { id: expect.any(String), name: "CPU 1", kind: "cpu" },
      { id: expect.any(String), name: "CPU 2", kind: "cpu" },
    ]);
    send(host, { type: "room:set-cpu-count", count: 2 });
    expect((await setCount(1)).players).toEqual(pair.players.slice(0, 2));
    expect(await setCount(0)).toEqual(initial);
  });

  it("CPU非対応のゲームでは設定を返さず操作も拒否する", async () => {
    const { host, initial } = await waitingRoom("aiuebattle");
    expect(initial).not.toHaveProperty("maxCpuSeats");
    send(host, { type: "room:set-cpu-count", count: 1 });
    expect(await host.queue.nextOfType("error")).toMatchObject({ message: "このゲームはCPUに対応していません" });
  });

  it("不正な数値や定員超過、未参加・非ホスト・開始後の操作は席を変えない", async () => {
    const { host, join, connect, setCount } = await waitingRoom();
    const outsider = await connect(crypto.randomUUID());
    const add = { type: "room:set-cpu-count", count: 1 };
    send(outsider, add);
    expect(await outsider.queue.nextOfType("error")).toMatchObject({ message: "先にルームに参加してください" });
    for (const count of [null, "1", 1.2, -1, 3, Number.MAX_SAFE_INTEGER + 1]) {
      send(host, { ...add, count });
      await host.queue.nextOfType("error");
    }
    const guest = await join();
    expect(guest.ack.ok).toBe(true);
    expect((await updated(host)).maxCpuSeats).toBe(1);
    send(guest, add);
    expect(await guest.queue.nextOfType("error")).toMatchObject({ message: expect.stringContaining("ホスト") });
    send(host, { ...add, count: 2 });
    await host.queue.nextOfType("error");
    const full = await setCount(1);
    expect(full.players).toHaveLength(3);
    expect(full.players[1]).not.toHaveProperty("kind");
    expect(full.players[2].kind).toBe("cpu");
    expect((await join()).ack).toMatchObject({ ok: false, error: "ルームが満員です" });
    send(host, { type: "game:start" });
    await frame(host, "game:started");
    send(host, { ...add, count: 0 });
    expect(await host.queue.nextOfType("error")).toMatchObject({ message: expect.stringContaining("待機中") });
  });

  it("定員のないゲームでもCPU上限を守り、ゲストと同名でも人間だけにホストを渡す", async () => {
    game.maxPlayers = null;
    cpu.maxSeats = 1;
    const { host, join, setCount, stub } = await waitingRoom();
    send(host, { type: "room:set-cpu-count", count: 2 });
    await host.queue.nextOfType("error");
    const seat = (await setCount(1)).players[1];
    const guest = await join();
    await updated(guest);
    await updated(host);
    send(host, { type: "room:leave" });
    const room = await updated(guest);
    expect(room.players.map(p => p.name)).toEqual(["CPU 1", "CPU 1"]);
    expect(room.hostId).toBe(guest.ack.data.playerId);
    expect(room.players[0]).toEqual(seat);
    send(guest, { type: "room:leave" });
    await guest.queue.nextOfType("room:left");
    expect(await runInDurableObject(stub, (_, state) => state.storage.get("room"))).toBeUndefined();
  });

  it("CPUを接続やプロフィールに変換せず、本人の複製した視界だけで合法手を確定する", async () => {
    const { host, playerId, setCount, alarmAt, stub, connect } = await waitingRoom();
    const seat = (await setCount(1)).players[1];
    const observed: string[][] = [];
    const values: number[] = [];
    cpu.canAct = (view, id) => {
      const submitted = view.submitted.includes(id);
      view.submitted.push("mutation");
      return !submitted;
    };
    cpu.chooseMove = (view, id, random) => {
      observed.push(Object.keys(view).sort(), [view.id, id], [...view.submitted]);
      view.submitted.push("mutation");
      values.push(random());
      return { type: "submit", value: view.value };
    };
    send(host, { type: "game:start" });
    const first = await frame(host, "game:started");
    const second = await frame(host);
    expect(first.state).toEqual({ id: playerId, value: expect.any(Number), submitted: [] });
    expect(first.sync.revision).toBe(0);
    expect(second.state).toEqual({ ...first.state, submitted: [seat.id] });
    expect(second.sync).toEqual({ ...first.sync, revision: 1 });
    expect(observed).toEqual([["id", "submitted", "value"], [seat.id, seat.id], []]);
    expect(values[0]).toBeGreaterThanOrEqual(0);
    expect(values[0]).toBeLessThan(1);
    expect(await alarmAt()).toBeNull();
    expect(await runInDurableObject(stub, async (_, state) => {
      const saved = await state.storage.get<{ sessions: Record<string, string> }>("room");
      return Object.values(saved!.sessions);
    })).toEqual([playerId]);
    const visitor = await connect(seat.id);
    send(visitor, { type: "session:reconnect", reqId: "try", sessionToken: seat.id });
    expect(await visitor.queue.nextOfType("ack")).toMatchObject({ ok: false });
    send(host, { type: "game:move", playerId: seat.id, move: { type: "submit", value: first.state.value } });
    expect((await frame(host)).state.submitted).toEqual([seat.id, playerId]);
    expect(await host.queue.nextOfType("game:ended")).toMatchObject({ result: { ranking: [seat.id, playerId] } });
  });

  it("人間の入力からCPUの応答まで順に配信し、ホストの希望とCPUで再戦する", async () => {
    game.roomOptions = { requireRematchRequests: true };
    cpu.canAct = (view, id) => view.submitted.length > 0 && !view.submitted.includes(id);
    const { host, playerId, setCount, alarmAt, sessionToken, connect } = await waitingRoom();
    const players = (await setCount(1)).players;
    const seat = players[1];
    send(host, { type: "game:start" });
    const first = await frame(host, "game:started");
    expect(await alarmAt()).toBeNull();
    send(host, { type: "game:move", move: { type: "submit", value: first.state.value } });
    expect(await frame(host)).toMatchObject({ state: { submitted: [playerId] }, sync: { revision: 1 } });
    expect(await frame(host)).toMatchObject({ state: { submitted: [playerId, seat.id] }, sync: { revision: 2 } });
    expect(await host.queue.nextOfType("game:ended")).toMatchObject({ resultPlayers: players });
    expect(await host.queue.nextOfType("game:rematch-updated")).toMatchObject({ playerIds: [seat.id] });
    expect(await alarmAt()).toBeNull();
    const reloaded = await connect(sessionToken);
    expect(await reloaded.queue.nextOfType("ack")).toMatchObject({
      data: { resultPlayers: players, rematchRequests: [seat.id], sync: { revision: 2 } },
    });
    send(host, { type: "game:start" });
    await host.queue.nextOfType("error");
    send(host, { type: "game:rematch-request" });
    expect(await host.queue.nextOfType("game:rematch-updated")).toMatchObject({ playerIds: [seat.id, playerId] });
    send(host, { type: "game:start" });
    const reset = await frame(host, "game:started");
    expect(reset.state.submitted).toEqual([]);
    expect(reset.sync.revision).toBe(0);
    expect(reset.sync.gameInstanceId).not.toBe(first.sync.gameInstanceId);
  });

  it.each(["例外", "形式", "違反"])("%sのときだけ新しい視界で代替手を1回試し、同じ検証を通す", async (failure) => {
    const { host, setCount } = await waitingRoom();
    const seat = (await setCount(1)).players[1];
    cpu.chooseMove = (view) => {
      view.submitted.push("mutation");
      if (failure === "例外") throw new Error("private");
      return failure === "形式" ? { type: "timeout" } : { type: "submit", value: -1 };
    };
    const fallback = vi.fn((view: Readonly<View>): Move => ({ type: "submit", value: view.value }));
    cpu.fallback = fallback;
    const parse = vi.spyOn(game, "parseMove");
    const validate = vi.spyOn(game, "validateMove");
    send(host, { type: "game:start" });
    expect((await frame(host)).state.submitted).toEqual([seat.id]);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback.mock.calls[0][0].submitted).toEqual([]);
    expect(parse).toHaveBeenCalledTimes(failure === "例外" ? 1 : 2);
    expect(validate).toHaveBeenCalledTimes(failure === "違反" ? 2 : 1);
  });

  it.each(["canAct", "chooseMove", "fallback"])("%sが失敗しても詳細を返さず順位なしで終了し、予約を残さない", async (failure) => {
    const { host, alarmAt, setCount } = await waitingRoom();
    await setCount(1);
    const fail = () => { throw new Error("private"); };
    if (failure === "canAct") cpu.canAct = fail;
    cpu.chooseMove = fail;
    if (failure === "fallback") cpu.fallback = () => ({ type: "submit", value: 99 });
    send(host, { type: "game:start" });
    await frame(host, "game:started");
    const ended = await host.queue.nextOfType("game:ended");
    expect(ended).toMatchObject({ result: { aborted: "cpu", ranking: null, reason: expect.stringContaining("CPU") } });
    expect(JSON.stringify(ended)).not.toContain("private");
    expect(await alarmAt()).toBeNull();
  });
});

describe("CPUとルームの期限", () => {
  async function twoCpus() {
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    const room = await waitingRoom();
    const { host, stub, setCount, alarmAt } = room;
    const players = (await setCount(2)).players;
    send(host, { type: "game:start" });
    await frame(host, "game:started");
    const first = await frame(host);
    expect(first.state.submitted).toEqual([players[1].id]);
    const due = (await alarmAt())!;
    expect(due).toBeGreaterThan(Date.now());
    const saved = () => runInDurableObject(stub, (_, state) => state.storage.get<{
      cpu?: { moves: number; pending?: GameSync & { seatId: string; at: number } };
      sync: GameSync; pendingRemovals: Record<string, number>;
    }>("room"));
    return { ...room, players, first, due, clock, saved };
  }

  it("同時提出は1手ずつ。休眠復帰後も早すぎる発火や二重実行では進めない", async () => {
    const { host, stub, due, alarmAt, players, first, clock, saved } = await twoCpus();
    expect((await saved())?.cpu).toEqual({
      moves: 1, pending: { ...first.sync, seatId: players[2].id, at: due },
    });
    // 休眠後と同じく、次のイベントは永続化されたルームだけから復元させる。
    await runInDurableObject(stub, (instance) => { Object.assign(instance, { room: null }); });
    clock.mockReturnValue(due - 1);
    await runDurableObjectAlarm(stub);
    expect(await alarmAt()).toBe(due);
    clock.mockReturnValue(due);
    await runDurableObjectAlarm(stub);
    expect(await frame(host)).toMatchObject({
      state: { submitted: [players[1].id, players[2].id] }, sync: { revision: 2 },
    });
    expect((await saved())?.cpu).toEqual({ moves: 2 });
    expect(await runDurableObjectAlarm(stub)).toBe(false);
    expect(await alarmAt()).toBeNull();
  });

  it.each([{ gameInstanceId: "old" }, { revision: 0 }, { seatId: "other" }])(
    "古い予約 %o を捨てて現在の局面で改めて予約する", async (stale) => {
      const { host, stub, due, players, clock, saved } = await twoCpus();
      await runInDurableObject(stub, async (instance, state) => {
        const data = await state.storage.get<{ cpu: { pending: GameSync } }>("room");
        Object.assign(data!.cpu.pending, stale);
        await state.storage.put("room", data);
        Object.assign(instance, { room: null });
      });
      clock.mockReturnValue(due);
      await runDurableObjectAlarm(stub);
      const restored = await saved();
      expect(restored?.sync.revision).toBe(1);
      expect(restored?.cpu?.pending).toMatchObject({ ...restored!.sync, seatId: players[2].id });
      expect(restored?.cpu?.pending?.at).toBeGreaterThan(due);
      clock.mockReturnValue(restored!.cpu!.pending!.at);
      await runDurableObjectAlarm(stub);
      expect((await frame(host)).sync.revision).toBe(2);
    },
  );

  it("人間の同時入力で局面が進んだら旧予約を消して二重提出を防ぐ", async () => {
    const { host, stub, first, alarmAt, players } = await twoCpus();
    send(host, { type: "game:move", move: { type: "submit", value: first.state.value } });
    expect((await frame(host)).sync.revision).toBe(2);
    expect((await frame(host)).state.submitted).toEqual([players[1].id, players[0].id, players[2].id]);
    await host.queue.nextOfType("game:ended");
    expect(await alarmAt()).toBeNull();
    expect(await runDurableObjectAlarm(stub)).toBe(false);
  });

  it("操作上限を超えるCPUの次の手は予約せずに止める", async () => {
    cpu.maxMovesPerGame = 1;
    const { host, stub, setCount } = await waitingRoom();
    await setCount(2);
    send(host, { type: "game:start" });
    expect((await frame(host)).sync.revision).toBe(1);
    expect(await host.queue.nextOfType("game:ended")).toMatchObject({
      result: { aborted: "cpu", ranking: null, reason: expect.stringContaining("上限") },
    });
    expect(await runDurableObjectAlarm(stub)).toBe(false);
  });

  it("全員切断でCPUだけを止め、復帰してから続きの1手を実行する", async () => {
    const { host, stub, sessionToken, playerId, alarmAt, due, clock, saved, connect } = await twoCpus();
    host.ws.close();
    await expect.poll(async () => (await saved())?.pendingRemovals[playerId]).toBeTypeOf("number");
    const away = await saved();
    expect(away?.cpu?.pending).toBeUndefined();
    expect(await alarmAt()).toBe(away!.pendingRemovals[playerId]);
    clock.mockReturnValue(due);
    const socket = await connect(sessionToken);
    expect(await socket.queue.nextOfType("ack")).toMatchObject({ data: { sync: { revision: 1 } } });
    const resumed = (await alarmAt())!;
    expect(resumed).toBeGreaterThan(due);
    expect(resumed).toBeLessThan(away!.pendingRemovals[playerId]);
    clock.mockReturnValue(resumed);
    await runDurableObjectAlarm(stub);
    expect((await frame(socket)).sync.revision).toBe(2);
    expect(await alarmAt()).toBeNull();
  });

  it("最後の人間の退出猶予が切れると、CPUが残っていても部屋を消す", async () => {
    const { host, stub, playerId, clock, saved } = await twoCpus();
    host.ws.close();
    await expect.poll(async () => (await saved())?.pendingRemovals[playerId]).toBeTypeOf("number");
    clock.mockReturnValue((await saved())!.pendingRemovals[playerId]);
    await runDurableObjectAlarm(stub);
    expect(await saved()).toBeUndefined();
    expect(await runDurableObjectAlarm(stub)).toBe(false);
  });

  it("遅延でゲームの締切とCPUの予定が両方過ぎたら期限を優先する", async () => {
    const create = game.createInitialState;
    game.createInitialState = (ids) => ({ ...create(ids), deadline: Date.now() + 100 });
    const choose = vi.spyOn(cpu, "chooseMove");
    const { host, due, clock, stub, saved } = await twoCpus();
    const pending = (await saved())!.cpu!.pending!;
    expect(due).toBeLessThan(pending.at);
    clock.mockReturnValue(pending.at + 1);
    await runDurableObjectAlarm(stub);
    expect((await frame(host)).state.submitted).toHaveLength(3);
    expect(await host.queue.nextOfType("game:ended")).toMatchObject({ result: { reason: "勝利" } });
    expect(choose).toHaveBeenCalledTimes(1);
    expect(await runDurableObjectAlarm(stub)).toBe(false);
  });

  it("期限によってCPUの手番になったときも期限の手とCPUの手を分けて配信する", async () => {
    const { host, playerId, setCount, alarmAt, stub } = await waitingRoom();
    const seat = (await setCount(1)).players[1];
    const at = Date.now() + 60_000;
    const create = game.createInitialState;
    game.createInitialState = (ids) => ({ ...create(ids), deadline: at });
    const apply = game.applyMove;
    game.applyMove = (state, move, id) => move.type === "timeout"
      ? { ...state, submitted: [playerId], deadline: null }
      : apply(state, move, id);
    cpu.canAct = (view) => view.submitted.length === 1;
    send(host, { type: "game:start" });
    await frame(host, "game:started");
    expect(await alarmAt()).toBe(at);
    vi.spyOn(Date, "now").mockReturnValue(at);
    await runDurableObjectAlarm(stub);
    expect((await frame(host)).state.submitted).toEqual([playerId]);
    expect((await frame(host)).state.submitted).toEqual([playerId, seat.id]);
    await host.queue.nextOfType("game:ended");
    expect(await alarmAt()).toBeNull();
  });

  it("退出とゲーム期限が同時ならCPUの予約とゲーム期限を破棄し、残った人間とCPUで再戦できる", async () => {
    game.maxPlayers = 4;
    const now = Date.now() + 60_000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    const create = game.createInitialState;
    game.createInitialState = (ids) => ({ ...create(ids), deadline: Date.now() + 30_000 });
    const { host, setCount, playerId, join, stub, alarmAt } = await waitingRoom();
    const pair = (await setCount(2)).players.slice(1);
    const guest = await join();
    const newHostId = guest.ack.data.playerId;
    const previous = await updated(guest);
    send(host, { type: "game:start" });
    const first = await frame(guest);
    host.ws.close();
    await expect.poll(() => runInDurableObject(stub, async (_, state) =>
      (await state.storage.get<{ pendingRemovals: Record<string, number> }>("room"))?.pendingRemovals[playerId],
    )).toBe(now + 30_000);
    clock.mockReturnValue(now + 30_000);
    await runDurableObjectAlarm(stub);
    expect(await guest.queue.nextOfType("game:ended")).toMatchObject({
      result: { forfeitedBy: { id: playerId } }, resultPlayers: previous.players,
    });
    const room = await updated(guest);
    expect(room.hostId).toBe(newHostId);
    expect(room.players.map(p => p.id)).toEqual([...pair.map(p => p.id), newHostId]);
    expect(await guest.queue.nextOfType("game:rematch-updated")).toMatchObject({ playerIds: pair.map(p => p.id) });
    expect(await alarmAt()).toBeNull();
    send(guest, { type: "game:rematch-request" });
    send(guest, { type: "game:start" });
    const restarted = await frame(guest, "game:started");
    expect(restarted.sync.gameInstanceId).not.toBe(first.sync.gameInstanceId);
    expect((await frame(guest)).state.submitted).toEqual([pair[0].id]);
  });
});

describe("即時応答の処理量", () => {
  it.each([false, true])("交互に50手。CPU使用=%sで入力ごとに1回保存し、alarmを増やさない", async (withCpu) => {
    const { host, join, playerId, setCount, stub } = await waitingRoom();
    const guest = withCpu ? null : await join();
    const opponent = guest ? guest.ack.data.playerId : (await setCount(1)).players[1].id;
    game.validateMove = (state, move, id) => move.type === "submit" && move.value === state.secrets[id]
      && id === (state.submitted.length % 2 === 0 ? playerId : opponent);
    game.getStatus = (state) => state.submitted.length === 50 ? "finished" : "playing";
    game.getRanking = () => null;
    cpu.canAct = (view) => view.submitted.length % 2 === 1;
    const choose = vi.spyOn(cpu, "chooseMove");
    send(host, { type: "game:start" });
    const human = await frame(host, "game:started");
    const other = guest && await frame(guest, "game:started");

    // 作成・参加・開始を除き、対戦中のストレージ呼び出し回数だけを比較する。
    const calls = await runInDurableObject(stub, (_, state) => {
      const put = vi.spyOn(state.storage, "put");
      const alarm = vi.spyOn(state.storage, "setAlarm");
      return () => ({ saves: put.mock.calls.length, alarms: alarm.mock.calls.length });
    });
    for (let turn = 0; turn < 25; turn++) {
      send(host, { type: "game:move", move: { type: "submit", value: human.state.value } });
      expect((await frame(host)).sync.revision).toBe(turn * 2 + 1);
      if (guest) expect((await frame(guest)).sync.revision).toBe(turn * 2 + 1);
      if (guest && other) send(guest, { type: "game:move", move: { type: "submit", value: other.state.value } });
      expect((await frame(host)).sync.revision).toBe((turn + 1) * 2);
      if (guest) expect((await frame(guest)).sync.revision).toBe((turn + 1) * 2);
    }
    await host.queue.nextOfType("game:ended");
    expect(calls()).toEqual({ saves: withCpu ? 25 : 50, alarms: 0 });
    expect(choose).toHaveBeenCalledTimes(withCpu ? 25 : 0);
  });
});
