import { env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { hyperRobotDefinition, type HyperRobotView } from "@bodobako/shared";
import { replayGame } from "@bodobako/shared/testing";
import { describe, expect, it, vi } from "vitest";
import { connectWs, createRoom, sendMsg } from "./roomHarness";

describe("ハイパーロボットのサーバータイマー", () => {
  async function startRound() {
    const { code, sessionToken, playerId } = await createRoom("Alice", "hyper-robot");
    const stub = env.ROOM_SESSION.get(env.ROOM_SESSION.idFromName(code));
    const alice = await connectWs(code, sessionToken);
    const bobToken = crypto.randomUUID();
    const bob = await connectWs(code, bobToken);
    const move = (ws: WebSocket, value: unknown) => ws.send(JSON.stringify({ type: "game:move", move: value }));
    const update = async () => {
      const msg = await alice.queue.nextOfType("game:stateUpdated") as { state: HyperRobotView };
      return msg.state;
    };
    const alarmAt = () => runInDurableObject(stub, (_, state) => state.storage.getAlarm());
    await sendMsg(bob.ws, bob.queue, {
      type: "room:join", reqId: "join", sessionToken: bobToken, roomCode: code, playerName: "Bob",
    });
    alice.ws.send(JSON.stringify({ type: "game:start" }));
    await alice.queue.nextOfType("game:started");
    move(alice.ws, { type: "start-game", winChips: 3 });
    await update();
    return { code, stub, alice, bob, bobToken, playerId, move, update, alarmAt };
  }

  it("旧版での計時中に休眠した対戦を復元し、締切後の解答と獲得から5秒後の進行を各1回だけ保存する", async () => {
    const code = crypto.randomUUID().toUpperCase();
    const token = crypto.randomUUID();
    const stub = env.ROOM_SESSION.get(env.ROOM_SESSION.idFromName(code));
    const saved: Partial<HyperRobotView> = replayGame(hyperRobotDefinition, {
      seed: 1, playerIds: ["a", "b"],
      steps: [
        { playerId: "a", move: { type: "start-game", winChips: 5 } },
        { playerId: "a", move: { type: "bid", count: 2 } },
      ],
    });
    delete saved.deadlineAt;
    delete saved.steps;
    delete saved.round;
    const now = Date.now();
    await runInDurableObject(stub, async (_, state) => {
      await state.storage.put("room", {
        code, gameId: "hyper-robot", hostId: "a", status: "playing", gameResult: null,
        players: [{ id: "a", name: "Alice" }, { id: "b", name: "Bob" }],
        sessions: { [token]: "a", [crypto.randomUUID()]: "b" }, pendingRemovals: {}, rematchRequests: [],
        gameState: { ...saved, timerStartedAt: now - 61_000 },
        sync: { gameInstanceId: "old-match", revision: 2 },
      });
    });
    const { ws, queue } = await connectWs(code, token, true);
    try {
      const clock = vi.spyOn(Date, "now").mockReturnValue(now);
      expect(await queue.nextOfType("ack")).toMatchObject({
        data: { gameState: { phase: "solving", round: 1, steps: [], deadlineAt: null },
          sync: { gameInstanceId: "old-match", revision: 3 } },
      });
      for (const [moveCount, direction] of ["down", "right"].entries()) {
        ws.send(JSON.stringify({ type: "game:move", move: { type: "move-robot", color: "red", direction, moveCount, round: 1 } }));
        const update = await queue.nextOfType("game:stateUpdated");
        expect(update).toMatchObject({
          state: { phase: moveCount ? "revealing" : "solving", moveCount: moveCount + 1 },
          sync: { revision: 4 + moveCount },
        });
      }
      const expires = now + 5_000;
      expect(await runInDurableObject(stub, (_, state) => state.storage.getAlarm())).toBe(expires);
      clock.mockReturnValue(expires);
      await runDurableObjectAlarm(stub);
      const outcome = { phase: "bidding", round: 2, chips: { a: 1, b: 0 }, deadlineAt: null };
      expect(await queue.nextOfType("game:stateUpdated")).toMatchObject({ state: outcome, sync: { revision: 6 } });
      expect(await runDurableObjectAlarm(stub)).toBe(false);
      const room = await runInDurableObject(stub, (_, state) => state.storage.get("room"));
      expect(room).toMatchObject({ gameState: outcome, sync: { revision: 6 } });
      expect(room).not.toHaveProperty("gameState.timerStartedAt");
    } finally {
      vi.restoreAllMocks();
      ws.close();
    }
  });

  it("再宣言の締め切りちょうどの入力で次の目標に誤って宣言しない", async () => {
    const { stub, alice, bob, move, update, alarmAt } = await startRound();
    try {
      move(alice.ws, { type: "bid", count: 2 });
      const bid = await update();
      const clock = vi.spyOn(Date, "now").mockReturnValue(bid.deadlineAt!);
      await runDurableObjectAlarm(stub);
      expect(await update()).toMatchObject({ phase: "solving" });
      move(alice.ws, { type: "give-up", round: bid.round });
      const retry = await update();
      expect(retry.isRetry).toBe(true);
      clock.mockReturnValue(retry.deadlineAt!);
      move(alice.ws, { type: "bid", count: 3, round: retry.round });
      expect(await update()).toMatchObject({ lastSkip: "timeout", round: retry.round + 1, bids: [] });
      expect(await alice.queue.nextOfType("error")).toMatchObject({ message: "無効な手です" });
      expect(await alarmAt()).toBeNull();
    } finally {
      vi.restoreAllMocks();
      alice.ws.close();
      bob.ws.close();
    }
  });

  it("宣言なしでは無期限。更新後は古いアラームで締め切らず、期限で自動的に解答へ", async () => {
    const { stub, alice, bob, playerId, move, update, alarmAt } = await startRound();
    try {
      expect(await alarmAt()).toBeNull();
      move(alice.ws, { type: "end-bidding" });
      expect(await alice.queue.nextOfType("error")).toMatchObject({ message: "無効な手です" });
      move(alice.ws, { type: "bid", count: 7 });
      const first = await update();
      expect(await alarmAt()).toBe(first.deadlineAt);
      const clock = vi.spyOn(Date, "now").mockReturnValue(first.deadlineAt! - 5000);
      move(alice.ws, { type: "bid", count: 5 });
      const later = await update();
      expect(later.deadlineAt).toBe(first.deadlineAt! + 55_000);
      clock.mockReturnValue(first.deadlineAt!);
      await runDurableObjectAlarm(stub);
      expect(await alarmAt()).toBe(later.deadlineAt);
      clock.mockReturnValue(later.deadlineAt!);
      expect(await runDurableObjectAlarm(stub)).toBe(true);
      const solving = await update();
      expect(solving.phase).toBe("solving");
      expect(solving.bids[0]).toMatchObject({ playerId, count: 5 });
      expect(await alarmAt()).toBeNull();
      move(alice.ws, { type: "give-up" });
      const retry = await update();
      expect(retry.isRetry).toBe(true);
      clock.mockReturnValue(retry.deadlineAt!);
      await runDurableObjectAlarm(stub);
      expect(await update()).toMatchObject({ lastSkip: "timeout", deadlineAt: null, isRetry: false });
    } finally {
      vi.restoreAllMocks();
      alice.ws.close();
      bob.ws.close();
    }
  });

  it("切断猶予と締切が競合しても早い方を保持し、再接続後に期限を引き継ぐ", async () => {
    const { code, alice, bob, bobToken, move, update, alarmAt } = await startRound();
    move(alice.ws, { type: "bid", count: 5 });
    const initial = await update();
    bob.ws.close();
    await vi.waitFor(async () => expect(await alarmAt()).toBeLessThan(initial.deadlineAt!));
    const reconnect = await connectWs(code, bobToken, true);
    try {
      const ack = await reconnect.queue.nextOfType("ack") as {
        data: { room: { gameState: unknown }; gameState: HyperRobotView };
      };
      expect(ack.data.room.gameState).toBeNull();
      expect(ack.data.gameState.deadlineAt).toBe(initial.deadlineAt);
      expect(ack.data.gameState.serverNow).toBeGreaterThanOrEqual(initial.serverNow!);
      expect(await alarmAt()).toBe(initial.deadlineAt);
      // アラームが遅れた場合も、期限ちょうどの更新は受理されない。
      vi.spyOn(Date, "now").mockReturnValue(initial.deadlineAt!);
      move(alice.ws, { type: "bid", count: 1 });
      const solving = await update();
      expect(solving.phase).toBe("solving");
      expect(solving.bids[0].count).toBe(5);
      expect(await alarmAt()).toBeNull();
    } finally {
      vi.restoreAllMocks();
      alice.ws.close();
      reconnect.ws.close();
    }
  });

  it("切断猶予が切れた人や消滅したルームには、古い対戦を再開させない", async () => {
    const { code, stub, alice, bob, bobToken, move, update, alarmAt } = await startRound();
    try {
      move(alice.ws, { type: "bid", count: 8 });
      const bid = await update();
      bob.ws.close();
      await vi.waitFor(async () => expect(await alarmAt()).toBeLessThan(bid.deadlineAt!));
      vi.spyOn(Date, "now").mockReturnValue((await alarmAt())! + 1);
      await runDurableObjectAlarm(stub);
      expect(await alice.queue.nextOfType("game:ended")).toMatchObject({ result: { reason: "退出" } });
      expect(await alarmAt()).toBeNull();
      const expired = await connectWs(code, bobToken, true);
      expect(await expired.queue.nextOfType("room:left")).toMatchObject({
        reason: expect.stringContaining("復帰期限"),
      });
      expired.ws.close();
      alice.ws.send(JSON.stringify({ type: "room:leave" }));
      await alice.queue.nextOfType("room:left");
      const gone = await connectWs(code, bobToken, true);
      expect(await gone.queue.nextOfType("room:left")).toMatchObject({ reason: expect.stringContaining("復帰期限") });
      gone.ws.close();
    } finally {
      vi.restoreAllMocks();
      alice.ws.close();
    }
  });

  it("アラームより先に切断猶予ちょうどの再接続が届いても、期限を延長しない", async () => {
    const { code, alice, bob, bobToken, alarmAt } = await startRound();
    try {
      bob.ws.close();
      await vi.waitFor(async () => expect(await alarmAt()).toBeTypeOf("number"));
      vi.spyOn(Date, "now").mockReturnValue((await alarmAt())!);
      const expired = await connectWs(code, bobToken, true);
      expect(await expired.queue.nextOfType("room:left")).toMatchObject({ reason: expect.stringContaining("復帰期限") });
      expired.ws.close();
      expect(await alice.queue.nextOfType("game:ended")).toMatchObject({
        result: { reason: "退出", forfeitedBy: { name: "Bob" } },
      });
      expect(await alarmAt()).toBeNull();
    } finally {
      vi.restoreAllMocks();
      alice.ws.close();
    }
  });
});
