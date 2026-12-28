import { getGameDefinition, quacks as q, type GameMove } from "@bodobako/shared";
import { fixedRuntime, type ReplayStep } from "@bodobako/shared/testing";
import type { Scene } from "./scenes";

const playerIds = [..."abcd"];
const playerNames = { a: "あかね", b: "そうた", c: "ひかり", d: "みどり" };

/** 画面見本の抽選だけ固定。初期状態から正規の手で進め、盤面自体には手を加えない。 */
function table(cards: number[], settings = q.defaults) {
  const runtime = fixedRuntime(42);
  const game = getGameDefinition("quacks");
  let state = game.createInitialState(playerIds, "a", runtime);
  const steps: ReplayStep<GameMove<"quacks">>[] = [];
  const randomPrefix: number[] = [];
  function act(i: number, action: string | q.Command, rolls: number[] = []) {
    const playerId = playerIds[i];
    const { ticket } = game.getPlayerView(state, playerId);
    const cmd: q.Command = typeof action === "string" ? { type: "choose", choice: action } : action;
    const move = { ...ticket!, ...cmd };
    if (!game.validateMove(state, move, playerId)) throw new Error("クアックサルバーの局面手順を確認してください");
    steps.push({ playerId, move });
    state = game.applyMove(state, move, playerId, {
      ...runtime,
      random: () => {
        const value = rolls.shift() ?? runtime.random();
        randomPrefix.push(value);
        return value;
      },
    });
  }
  function draw(i: number, ...chips: q.Chip[]) {
    for (const chip of chips) {
      const bag = state.hidden[i].bag;
      const offset = bag.indexOf(chip);
      if (offset === -1) throw new Error("局面の抽選候補がありません");
      act(i, "draw", [(offset + 0.5) / bag.length]);
      const prompt = game.getPlayerView(state, playerIds[i]).prompt;
      if (prompt?.kind === "place") act(i, prompt.options.at(-1)!.key);
    }
  }
  const deck = Array.from({ length: 24 }, (_, i) => i + 1);
  const shuffle = Array.from({ length: 23 }, (_, i) => {
    const index = i < cards.length ? deck.indexOf(cards[i]) : 0;
    const r = (index + 0.5) / deck.length;
    deck[index] = deck[deck.length - 1];
    deck.pop();
    return r;
  });
  act(0, { type: "start", settings }, shuffle);
  function scene(id: string, title: string, viewer = "a"): Scene {
    return {
      gameId: "quacks",
      id,
      title,
      seed: 42,
      playerIds,
      playerNames,
      viewer,
      steps: [...steps],
      randomPrefix: [...randomPrefix],
    };
  }
  return {
    act,
    draw,
    scene,
    buy: (i: number, ...items: q.Chip[]) => act(i, { type: "buy", items }),
    roll: (i: number, side: number) => act(i, "roll", [(side + 0.5) / 6]),
  };
}

function fourthRound() {
  const { act, draw, roll, buy, scene } = table([13, 1, 16, 24]);
  const all = [0, 1, 2, 3];
  for (const i of all) act(i, "points");
  for (const i of all) {
    draw(i, "白3", "白2", "白2", "橙1", "緑1");
    act(i, "stop");
  }
  for (const i of all) roll(i, 2);
  for (const i of all) act(i, i ? "use" : "pass");
  for (const i of all) buy(i, "赤2");
  for (const i of [1, 2, 3]) act(i, "pot");

  for (const i of all) {
    draw(i, "白3", "白2", "白2", "橙1", "赤2", "緑1");
    act(i, "stop");
  }
  for (const i of [1, 2, 3]) roll(i, 2);
  for (const i of [1, 2, 3, 0]) act(i, i ? "use" : "pass");
  for (const i of [1, 2, 3]) buy(i, "緑4");
  buy(0);
  for (const i of [1, 2, 3]) act(i, "pot");

  for (const i of all) {
    draw(i, "白3", "橙1", "赤2", "緑1");
    if (i) draw(i, "緑4");
    if (i === 0) draw(i, "白2", "白2");
    else if (i === 2) draw(i, "白1");
    else draw(i, "白2", "白1");
    act(i, "stop");
  }
  roll(3, 3);
  roll(1, 0);
  act(2, "use");
  for (const i of [2, 3, 0, 1]) buy(i);
  for (const i of [3, 0]) act(i, "end");

  draw(0, "橙1", "白2", "緑1", "白3", "赤2", "白1");
  draw(1, "白3", "白2", "橙1", "赤2", "緑1");
  act(1, "stop");
  draw(2, "白3", "白1", "橙1", "緑1");
  draw(3, "緑4", "白3", "白2", "白2", "白1");
  const brew = scene("brew", "第4回・白合計6と薬ビン");
  act(0, "stop");
  act(2, "stop");
  roll(0, 0);
  act(1, "pass");
  act(2, "pass");
  act(3, "D");
  return [brew, scene("buy", "第4回・予算15で購入")];
}

function extra() {
  const { act, draw, scene } = table([22]);
  for (const i of [0, 1, 2, 3]) {
    draw(i, "白3", "白2", "白1", "橙1");
    act(i, "stop");
  }
  act(0, "5", [0, 0.99, 0.99, 0.99, 0]);
  return scene("extra", "強力な材料・自分だけの候補5枚");
}

function remedies() {
  const retry = table([21]);
  retry.draw(0, "白3", "白2", "白2", "白1");
  const burst = table([17]);
  const reds = table([5], { ...q.defaults, books: { ...q.defaults.books, 赤: 2 } });
  const dice = table([20]);
  for (const i of [0, 1, 2, 3]) reds.act(i, "赤2");
  for (const i of [0, 1, 2, 3]) {
    burst.draw(i, "白3", "白2", "白2", "白1");
    reds.draw(i, "赤2", "白1");
    reds.act(i, "stop");
    dice.draw(i, "橙1", "白2", "白3");
    dice.act(i, "stop");
  }
  return [
    retry.scene("retry", "二度目の機会・4枚目に白合計8"),
    burst.scene("burst", "全員バースト・DとEの選択"),
    reds.scene("reds", "赤の本2・一斉公開前"),
    dice.scene("dice", "鍋いっぱい・最遠4席が各2投"),
  ];
}

function lastRoll() {
  const { act, draw, roll, buy, scene } = table([11, 23, 16, 17, 10, 12, 19, 15, 24]);
  const all = [0, 1, 2, 3];
  for (let round = 1; round < 9; round++) {
    for (const i of all) {
      draw(i, "橙1");
      act(i, "stop");
    }
    const order = q.ordered(all, (round - 1) % 4);
    for (const i of order) roll(i, 0);
    if (round === 2) for (const i of order) buy(i);
  }
  for (const i of all) act(i, "stop");
  roll(0, 2);
  roll(1, 2);
  roll(2, 0);
  return scene("finish", "第9回・共同勝利直前のダイス", "d");
}

const [brew, buy] = fourthRound();
const longName = "とても長い参加者名のプレイヤーです二十字";

export const quacksScenes = [
  brew,
  buy,
  extra(),
  ...remedies(),
  lastRoll(),
  {
    ...brew,
    id: "names",
    title: "第4回・20文字の同名4人",
    playerNames: Object.fromEntries(playerIds.map((id) => [id, longName])),
  },
  table([11], { ...q.defaults, tubes: true, simultaneous: true }).scene("tubes", "試験管面・全回同時公開"),
];
