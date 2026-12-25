import { hellapagosDefinition, type HellapagosView, type RoomInfo } from "@bodobako/shared";
import { env, runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { connectWs, createRoom, sendMsg } from "./roomHarness";

it("改名前に保存した対戦へヘルパゴスとして復帰し、手札の公開範囲を保つ", async () => {
  const code = "HPAQ";
  const sessionToken = crypto.randomUUID();
  const ids = ["A", "B", "C"];
  const gameState = hellapagosDefinition.createInitialState(ids);
  const stub = env.ROOM_SESSION.get(env.ROOM_SESSION.idFromName(code));
  await runInDurableObject(stub, async (_, state) => {
    await state.storage.put("room", {
      code,
      gameId: "mujinto",
      status: "playing",
      hostId: "A",
      players: ids.map((id) => ({ id, name: id })),
      sessions: { [sessionToken]: "A" },
      pendingRemovals: {},
      rematchRequests: [],
      gameState,
      gameResult: null,
    });
  });
  const { ws, queue } = await connectWs(code, sessionToken);
  try {
    const { data } = (await queue.nextOfType("ack")) as {
      data: { room: RoomInfo; gameState: HellapagosView };
    };
    expect(data.room.gameId).toBe("hellapagos");
    expect(data.room.gameState).toBeNull();
    expect(data.gameState).toEqual(hellapagosDefinition.getPlayerView(gameState, "A"));
  } finally {
    ws.close();
  }
});

it("ヘルパゴスはルーム通知にも再接続にも他人の手札や山札を含めない", async () => {
  const { code, sessionToken } = await createRoom("A", "hellapagos");
  const host = await connectWs(code, sessionToken);
  await host.queue.nextOfType("ack");
  await host.queue.nextOfType("room:updated");
  const guests = [];
  for (const name of ["B", "C"]) {
    const token = crypto.randomUUID();
    const guest = await connectWs(code, token);
    await sendMsg(guest.ws, guest.queue, {
      type: "room:join",
      reqId: name,
      playerName: name,
      roomCode: code,
      sessionToken: token,
    });
    guests.push(guest);
    await host.queue.nextOfType("room:updated");
  }
  host.ws.send(JSON.stringify({ type: "game:start" }));
  const update = (await host.queue.nextOfType("room:updated")) as { room: { gameState: unknown } };
  expect(update.room.gameState).toBeNull();
  const views = await Promise.all(
    [host, ...guests].map(
      async ({ queue }) => ((await queue.nextOfType("game:started")) as { state: HellapagosView }).state,
    ),
  );
  for (const view of views) {
    expect(view.hand).toHaveLength(4);
    expect(JSON.stringify(view)).not.toMatch(/"hands"|"deck"|"weather"|"serial"|"votes"/);
  }
  expect(new Set(views.map((v) => v.me)).size).toBe(3);
  const restored = await connectWs(code, sessionToken);
  const ack = (await restored.queue.nextOfType("ack")) as {
    data: { gameState: unknown; room: { gameState: unknown } };
  };
  expect(ack.data.room.gameState).toBeNull();
  expect(ack.data.gameState).toEqual(views[0]);
  for (const c of [host, ...guests, restored]) c.ws.close();
});
