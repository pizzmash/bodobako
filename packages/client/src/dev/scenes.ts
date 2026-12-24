import { getAllGames, getGameDefinition, type GameMove, type GameId, type GameResult } from "@bodobako/shared";
import { fixedRuntime, replayGame, type ReplayStep } from "@bodobako/shared/testing";
import type { GameStateEntry } from "@bodobako/shared";

export interface Scene {
  gameId: string;
  id: string;
  title: string;
  playerIds: string[];
  viewer: string;
  steps: ReplayStep[];
  seed: number;
}

const seats = [..."abcdefghij"];
const names = ["あおい", "かえで", "すみれ", "なつ", "ゆい", "たくみ", "みなと", "ひなた", "まこと", "そら"];

export function getPlayers(scene: Scene) {
  return scene.playerIds.map((id, i) => ({
    id,
    name: scene.id === "full" && i === 1 ? "とても長い参加者名のプレイヤーです二十字" : names[i] ?? `ゲスト${i + 1}`,
  }));
}

type Step<K extends GameId> = ReplayStep<GameMove<K>>;
const duel: Step<"bluffit">[] = [
  { playerId: "a", move: { type: "bid", round: 1, value: 4 } },
  { playerId: "b", move: { type: "bid", round: 1, value: 8 } },
  { playerId: "c", move: { type: "bid", round: 1, value: 2 } },
  { playerId: "a", move: { type: "take", round: 1, value: 9 } },
  { playerId: "b", move: { type: "challenge", round: 1, target: "a" } },
];

const eliminated: Step<"coyote">[] = [];
for (let round = 0; round < 3; round++) {
  const revision = round * 3;
  eliminated.push(
    { playerId: "a", move: { type: "bid", value: 999, expectedRevision: revision } },
    { playerId: "b", move: { type: "challenge", expectedRevision: revision + 1 } },
    { playerId: round < 2 ? "a" : "b", move: { type: "continue", expectedRevision: revision + 2 } },
  );
}

const solving: Step<"hyper-robot">[] = [
  { playerId: "a", move: { type: "start-game", winChips: 5 } },
  { playerId: "a", move: { type: "bid", count: 8 } },
  { playerId: "b", move: { type: "bid", count: 10 } },
  { playerId: "a", move: { type: "end-bidding" } },
];

const selection: Step<"nyamens">[] = [
  { playerId: "a", move: { type: "role-ready" } },
  { playerId: "b", move: { type: "role-ready" } },
  { playerId: "a", move: { type: "roll-dice" } },
];

const trio = { seed: 1, playerIds: seats.slice(0, 3) };
export const scenes: Scene[] = [
  { ...trio, gameId: "bluffit", id: "duel", title: "一騎打ち・公開直前", viewer: "b", steps: duel },
  { ...trio, gameId: "coyote", id: "result", title: "ラウンドの結果", viewer: "a", steps: eliminated.slice(0, 2) },
  { ...trio, gameId: "coyote", id: "eliminated", title: "脱落後の観戦", viewer: "a", steps: eliminated },
  { seed: 1, playerIds: seats, gameId: "coyote", id: "full", title: "10人・長い名前", viewer: "a", steps: [] },
  { seed: 1, playerIds: ["a", "b"], gameId: "hyper-robot", id: "solving", title: "8手で解答中", viewer: "a", steps: solving },
  { seed: 11, playerIds: ["a", "b"], gameId: "nyamens", id: "selection", title: "修理に2枚提出", viewer: "a", steps: selection },
  ...getAllGames().map(({ id, minPlayers }) => ({
    seed: 1, playerIds: seats.slice(0, minPlayers), gameId: id, id: "initial", title: "開始直後", viewer: "a", steps: [],
  })),
];

export function playScene(scene: Scene, viewer: string, actions: ReplayStep[] = []) {
  const def = getGameDefinition(scene.gameId);
  if (!def || !scene.playerIds.includes(viewer)) throw new Error("局面または視点が不正です");
  const runtime = fixedRuntime(scene.seed);
  const state = replayGame(def, { ...scene, steps: [...scene.steps, ...actions] }, runtime);
  // 通常の WebSocket と同じく、本人用の表示だけを JSON 化して盤面に渡す。
  const view = def.getPlayerView(state, viewer, runtime);
  const gameState = { gameId: def.id, state: JSON.parse(JSON.stringify(view)) } as GameStateEntry;
  const status = def.getStatus(state);
  const ranking = status === "finished" ? def.getRanking(state) : null;
  const gameResult: GameResult | null = status === "finished"
    ? { ranking, reason: ranking?.length ? "勝利" : "引き分け" }
    : null;
  return { gameState, status, gameResult };
}
