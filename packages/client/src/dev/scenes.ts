import { getAllGames, getGameDefinition, type GameMove, type GameId, type GameResult } from "@bodobako/shared";
import { fixedRuntime, replayGame, type ReplayStep } from "@bodobako/shared/testing";
import type { GameStateEntry } from "@bodobako/shared";
import { blokusScenes } from "./blokus";
import { quacksScenes } from "./quacks";

export interface Scene {
  gameId: string;
  id: string;
  title: string;
  playerIds: string[];
  playerNames?: Record<string, string>;
  viewer: string;
  steps: ReplayStep[];
  seed: number;
  /** 図版の検証用。指定した最初の抽選以降はシードの乱数に戻る。 */
  randomPrefix?: number[];
}

const seats = [..."abcdefghijkl"];
const names = ["あおい", "かえで", "すみれ", "なつ", "ゆい", "たくみ", "みなと", "ひなた", "まこと", "そら", "れん", "あかり"];
const longName = "とても長い参加者名のプレイヤーです二十字";

export function getPlayers(scene: Scene) {
  return scene.playerIds.map((id, i) => ({
    id,
    name: scene.playerNames?.[id] ?? names[i] ?? `ゲスト${i + 1}`,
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
  { playerId: "a", move: { type: "confirm-bid" } },
  { playerId: "b", move: { type: "confirm-bid" } },
];

const selection: Step<"nyamens">[] = [
  { playerId: "a", move: { type: "role-ready" } },
  { playerId: "b", move: { type: "role-ready" } },
  { playerId: "a", move: { type: "roll-dice" } },
];

type NyaStep = Step<"nyamens">;
// 空の箱での補充。最後の数字札を確認して閉じた後、次の当番が振る。
const bonus: NyaStep[] = [
  ...selection,
  { playerId: "a", move: { type: "draw-card" } },
  { playerId: "a", move: { type: "draw-card" } },
  { playerId: "b", move: { type: "roll-dice" } },
];

// 5人が1枚ずつ提出する出目5の局面。イベントの順番も同じ乱数列で再現する。
const crew = { playerIds: seats.slice(0, 5), gameId: "nyamens" as const, playerNames: { c: longName } };
const crewReady: NyaStep[] = crew.playerIds.map(playerId => ({ playerId, move: { type: "role-ready" } }));
function reveal(cards: number[]): NyaStep[] {
  return [
    ...crewReady, { playerId: "a", move: { type: "roll-dice" } },
    ...cards.map((card, i): NyaStep => ({ playerId: seats[i], move: { type: "select-cards", cards: [card] } })),
    { playerId: "a", move: { type: "confirm-submission" } },
  ];
}
function place(card: number, destination: "up" | "down" | "recycle"): NyaStep {
  return { playerId: "a", move: { type: "place-card", card, destination } };
}
const firstRepair = reveal([9, 12, 29, 22, 5]);
const repair = [...firstRepair, place(5, "up"), place(29, "down"), place(12, "recycle")];
const vote = [...firstRepair, place(29, "up"), place(5, "down"), place(12, "recycle")];
function repairAndDraw(cards: number[], draws: string) {
  return [
    ...reveal(cards),
    ...[...cards].sort((a, b) => a - b).map((card, i) => place(card, i === cards.length - 1 ? "down" : "up")),
    ...[...draws].map((playerId): NyaStep => ({ playerId, move: { type: "draw-card" } })),
  ];
}

const battle: Step<"aiuebattle">[] = [
  { playerId: "a", move: { type: "select-topic", topic: "動物" } },
  { playerId: "a", move: { type: "submit-word", word: [..."きりん"] } },
  { playerId: "b", move: { type: "submit-word", word: [..."いるか"] } },
  { playerId: "c", move: { type: "submit-word", word: [..."うさき"] } },
  { playerId: "d", move: { type: "submit-word", word: [..."くま"] } },
  { playerId: "e", move: { type: "submit-word", word: [..."かめ"] } },
];

// 4席の追跡。seed 1116 は H1〜H3 が a,b,c の順で、H2 が最初の痕跡を見つける。
const patrol = { seed: 1116, playerIds: seats.slice(0, 4), gameId: "citychase" as const, playerNames: { b: longName } };
function fly(playerId: string, type: "move-helicopter" | "search-building", row: number, col: number): Step<"citychase"> {
  return { playerId, move: { type, helicopterIndex: seats.indexOf(playerId), pos: { row, col } } };
}
const pursuit: Step<"citychase">[] = [
  { playerId: "a", move: { type: "assign-criminal", targetId: "d" } },
  { playerId: "a", move: { type: "place-helicopter", pos: { row: 2, col: 1 } } },
  { playerId: "b", move: { type: "place-helicopter", pos: { row: 0, col: 2 } } },
  { playerId: "c", move: { type: "place-helicopter", pos: { row: 3, col: 0 } } },
  { playerId: "d", move: { type: "place-criminal", pos: { row: 0, col: 3 } } },
  fly("a", "search-building", 3, 2), fly("b", "search-building", 0, 2), fly("c", "search-building", 3, 0),
  { playerId: "d", move: { type: "move-criminal", pos: { row: 1, col: 3 } } },
  fly("a", "move-helicopter", 2, 2), fly("b", "search-building", 0, 3), fly("c", "move-helicopter", 3, 1),
  { playerId: "d", move: { type: "move-criminal", pos: { row: 1, col: 2 } } },
  fly("a", "move-helicopter", 1, 2), fly("b", "move-helicopter", 0, 3), fly("c", "move-helicopter", 2, 1),
  { playerId: "d", move: { type: "move-criminal", pos: { row: 1, col: 1 } } },
];
const escape = [
  ...pursuit,
  fly("a", "search-building", 1, 3), fly("b", "search-building", 0, 4), fly("c", "search-building", 3, 1),
];

const challenge: Step<"ciao-ciao">[] = [
  { playerId: "a", move: { type: "roll" } },
  { playerId: "a", move: { type: "declare", value: 4 } },
];

// a は毎回4、ほかの3人は1を宣言。9周目の a がゴールする直前で止める。
const bridgePlayers = seats.slice(0, 4);
const lastGoal: Step<"ciao-ciao">[] = [];
for (let round = 0; round < 8; round++) {
  for (const [i, playerId] of bridgePlayers.entries()) {
    lastGoal.push(
      { playerId, move: { type: "roll" } },
      { playerId, move: { type: "declare", value: i === 0 ? 4 : 1 } },
    );
    for (let offset = 1; offset < bridgePlayers.length; offset++) {
      const next = bridgePlayers[(i + offset) % bridgePlayers.length];
      lastGoal.push({ playerId: next, move: { type: "challenge", action: "trust" } });
    }
  }
}
lastGoal.push(
  ...challenge,
  { playerId: "b", move: { type: "challenge", action: "trust" } },
  { playerId: "c", move: { type: "challenge", action: "trust" } },
);

const lastSet: Step<"nana">[] = [2, 4, 5].map(fieldIndex => ({
  playerId: "a", move: { type: "flip-field", fieldIndex },
}));
const lastChip: Step<"hyper-robot">[] = [
  { playerId: "a", move: { type: "start-game", winChips: 1 } },
  ...solving.slice(1),
  ...seats.slice(2, 10).map(playerId => ({ playerId, move: { type: "pass" as const } })),
];

const order: Step<"sonic-restaurant">[] = [
  { playerId: "a", move: { type: "countdown-complete" } },
  { playerId: "a", move: { type: "play-card", card: "チャー", handIndex: 4 } },
  { playerId: "b", move: { type: "play-card", card: "シュー", handIndex: 7 } },
];

const trio = { seed: 1, playerIds: seats.slice(0, 3) };

function timeBomb(seed: number, includeSpy: boolean, targets: string, positions: number[] = []) {
  const playerIds = seats.slice(0, 4);
  const { matchId } = getGameDefinition("time-bomb").createInitialState(playerIds, "a", fixedRuntime(seed)).board;
  const steps: Step<"time-bomb">[] = [
    { playerId: "a", move: { type: "deal", matchId, includeSpy } },
    ...[...targets].map((targetId, i): Step<"time-bomb"> => ({
      playerId: targets[i - 1] ?? "a",
      move: { type: "cut", matchId, targetId, turn: i + 1, position: positions[i] ?? 1 },
    })),
  ];
  return { seed, playerIds, gameId: "time-bomb", viewer: targets.at(-1) ?? "a", steps };
}

// 12人で2日間、追加の伐採をせずに木材だけを集める。2日目の配給で食料が4人分足りない。
const islanders = seats.slice(0, 12);
function islandVote(): Step<"hellapagos">[] {
  const game = getGameDefinition("hellapagos");
  const { match, leader } = game.createInitialState(islanders, "a", fixedRuntime(1)).board;
  const steps: Step<"hellapagos">[] = [];
  const advance = (playerId: string) => steps.push({ playerId, move: { match, step: steps.length + 1, type: "advance" } });
  for (const first of [leader, (leader + islanders.length - 1) % islanders.length]) {
    advance(islanders[first]);
    for (const playerId of [...islanders.slice(first), ...islanders.slice(0, first)]) {
      steps.push({ playerId, move: { match, step: steps.length + 1, type: "act", action: "chop", extra: 0 } });
      advance(playerId);
    }
    advance(islanders[first]);
    advance(islanders[first]);
  }
  return steps;
}

const geisterEscape: Step<"geister">[] = [
  { playerId: "a", move: { type: "setup", blue: [0, 2, 4, 7] } },
  { playerId: "b", move: { type: "setup", blue: [0, 1, 3, 6] } },
  ...[[25, 19], [7, 13], [19, 13], [10, 11], [13, 12], [11, 10], [12, 6], [10, 11], [6, 0], [11, 10]]
    .map(([from, to], ply): Step<"geister"> => ({
      playerId: ply % 2 ? "b" : "a", move: { type: "move", from, to, ply },
    })),
];

export const scenes: Scene[] = [
  { ...trio, gameId: "bluffit", id: "duel", title: "一騎打ち・公開直前", viewer: "b", steps: duel },
  { ...trio, gameId: "coyote", id: "result", title: "ラウンドの結果", viewer: "a", steps: eliminated.slice(0, 2) },
  { ...trio, gameId: "coyote", id: "eliminated", title: "脱落後の観戦", viewer: "a", steps: eliminated },
  { seed: 1, playerIds: ["a", "b"], gameId: "hyper-robot", id: "solving", title: "8手で解答中", viewer: "a", steps: solving },
  { ...crew, seed: 1, id: "roll", title: "5人・最初の当番", viewer: "a", steps: crewReady },
  { ...crew, seed: 1, id: "repair", title: "修理台と残り2枚", viewer: "a", steps: repair },
  { ...crew, seed: 1, id: "vote", title: "修理失敗・投票", viewer: "a", steps: vote },
  { ...crew, seed: 41, id: "wolf", title: "オオカミ・各自1枚", viewer: "b", steps: repairAndDraw([27, 7, 4, 29, 3], "aabccddee") },
  // e がシロクマ、チューニングの順に引く。b の交換後は c の指名。
  { ...crew, seed: 225, id: "tuning", title: "チューニング・交換", viewer: "b", steps: repairAndDraw([26, 7, 16, 25, 5], "abcdeeee") },
  { ...crew, seed: 205, id: "bear", title: "シロクマ・指名", viewer: "b", steps: repairAndDraw([24, 26, 5, 19, 13], "abbcdee") },
  { seed: 11, playerIds: ["a", "b"], gameId: "nyamens", id: "selection", title: "修理に2枚提出", viewer: "a", steps: selection },
  { seed: 3, playerIds: ["a", "b"], gameId: "nyamens", id: "bonus", title: "追加補充後の手札7枚", viewer: "a", steps: bonus },
  {
    seed: 1, playerIds: seats.slice(0, 10), gameId: "coyote", id: "bid", title: "10人・宣言直後の長い名前", viewer: "a",
    playerNames: { c: longName, d: "次に手番が回ってくるとても長い名前の選手" },
    steps: [{ playerId: "c", move: { type: "bid", value: 123, expectedRevision: 0 } }],
  },
  { ...patrol, id: "pursuit", title: "警察・移動と捜索", viewer: "a", steps: pursuit },
  { ...patrol, id: "escape", title: "犯人・未訪問のビルへ移動", viewer: "d", steps: escape },
  { seed: 2000, playerIds: seats.slice(0, 5), gameId: "aiuebattle", id: "battle", title: "5人・攻撃開始", viewer: "a", steps: battle, playerNames: { b: longName } },
  { seed: 1, playerIds: ["a", "b"], gameId: "ciao-ciao", id: "challenge", title: "宣言を疑う", viewer: "b", steps: challenge, playerNames: { a: longName } },
  { seed: 1, playerIds: seats.slice(0, 6), gameId: "sonic-restaurant", id: "order", title: "6人・皿に2枚", viewer: "a", steps: order },
  { seed: 1524, playerIds: seats.slice(0, 5), gameId: "nana", id: "finish", title: "5人・7のセット獲得直前", viewer: "a", steps: lastSet, playerNames: { b: longName } },
  { seed: 1, playerIds: bridgePlayers, gameId: "ciao-ciao", id: "finish", title: "4人・3個目のゴール直前", viewer: "d", steps: lastGoal, playerNames: { b: longName } },
  { seed: 1, playerIds: seats.slice(0, 10), gameId: "hyper-robot", id: "finish", title: "10人・あと1枚で終了", viewer: "a", steps: lastChip, playerNames: { b: longName } },
  { seed: 1, playerIds: islanders, gameId: "hellapagos", id: "vote", title: "12人・食料不足の秘密投票", viewer: "a", steps: islandVote(), playerNames: { l: longName } },
  { ...timeBomb(7, false, "bcb", [2, 1, 3]), id: "round", title: "4人・配り直しの直前" },
  { ...timeBomb(27, true, "bcda".repeat(3) + "bab", [...Array(14).fill(1), 2]), id: "finish", title: "スパイ入り・最後の切断" },
  { ...timeBomb(767, true, ""), id: "absent", title: "ボマー団不在・全員敗北の直前" },
  ...blokusScenes,
  ...quacksScenes,
  { seed: 1, playerIds: ["a", "b"], gameId: "geister", id: "escape", title: "青が脱出できる手番", viewer: "a", steps: geisterEscape, playerNames: { b: longName } },
  ...getAllGames().map(({ id, minPlayers }) => ({
    seed: 1, playerIds: seats.slice(0, minPlayers), gameId: id, id: "initial", title: "開始直後", viewer: "a", steps: [],
  })),
  ...getAllGames().map(({ id, maxPlayers }) => {
    const playerIds = seats.slice(0, maxPlayers ?? 10);
    return {
      // チャオチャオは宣言欄が最も高くなる「×」の出目。
      seed: id === "ciao-ciao" ? 1250 : 1, playerIds, gameId: id, id: "full", title: `${playerIds.length}人・長い名前`, viewer: "a", steps: [], playerNames: { b: longName },
    };
  }),
];

export function playScene(scene: Scene, viewer: string, actions: ReplayStep[] = []) {
  const def = getGameDefinition(scene.gameId);
  if (!def || !scene.playerIds.includes(viewer)) throw new Error("局面または視点が不正です");
  const runtime = fixedRuntime(scene.seed);
  if (scene.randomPrefix) {
    const values = scene.randomPrefix;
    const random = runtime.random;
    let i = 0;
    runtime.random = () => values[i++] ?? random();
  }
  const state = replayGame(def, { ...scene, steps: [...scene.steps, ...actions] }, runtime);
  // 通常の WebSocket と同じく、本人用の表示だけを JSON 化して盤面に渡す。
  const view = def.getPlayerView(state, viewer, runtime);
  const gameState = { gameId: def.id, state: JSON.parse(JSON.stringify(view)) } as GameStateEntry;
  const status = def.getStatus(state);
  const ranking = status === "finished" ? def.getRanking(state) : null;
  const gameResult: GameResult | null = status === "finished"
    ? def.getResult?.(state) ?? { ranking, reason: ranking?.length ? "勝利" : "引き分け" }
    : null;
  return { gameState, status, gameResult };
}
