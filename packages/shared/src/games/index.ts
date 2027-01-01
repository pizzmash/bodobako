import type { GameDefinition } from "../types/game.js";
import { aiuebattleDefinition } from "./aiuebattle/index.js";
import { blokusTrigonDefinition } from "./blokus-trigon/index.js";
import { blokusDefinition } from "./blokus/index.js";
import { bluffitDefinition } from "./bluffit/index.js";
import { ciaoCiaoDefinition } from "./ciao-ciao/index.js";
import { citychaseDefinition } from "./citychase/index.js";
import { coyoteDefinition } from "./coyote/index.js";
import { geisterDefinition } from "./geister/definition.js";
import { hellapagosDefinition } from "./hellapagos/definition.js";
import { hyperRobotDefinition } from "./hyper-robot/definition.js";
import { nanaDefinition } from "./nana/index.js";
import { nyaMensDefinition } from "./nyamens/index.js";
import { quacksDefinition } from "./quacks/definition.js";
import { sonicRestaurantGame } from "./sonic-restaurant/index.js";
import { timeBombDefinition } from "./time-bomb/definition.js";

/** 登録順がロビーの表示順。ID とルール・手・各席の表示型はここから導出する。 */
const games = {
  coyote: coyoteDefinition,
  aiuebattle: aiuebattleDefinition,
  "ciao-ciao": ciaoCiaoDefinition,
  citychase: citychaseDefinition,
  "sonic-restaurant": sonicRestaurantGame,
  blokus: blokusDefinition,
  "blokus-trigon": blokusTrigonDefinition,
  nana: nanaDefinition,
  nyamens: nyaMensDefinition,
  "hyper-robot": hyperRobotDefinition,
  bluffit: bluffitDefinition,
  hellapagos: hellapagosDefinition,
  "time-bomb": timeBombDefinition,
  quacks: quacksDefinition,
  geister: geisterDefinition,
} satisfies Record<string, GameDefinition>;

export type GameDefinitionMap = typeof games;
export type GameId = keyof GameDefinitionMap;
export type GameState<K extends GameId> = ReturnType<GameDefinitionMap[K]["createInitialState"]>;
export type GameMove<K extends GameId> = Parameters<GameDefinitionMap[K]["applyMove"]>[1];
export type GamePlayerView<K extends GameId> = ReturnType<GameDefinitionMap[K]["getPlayerView"]>;
export type GameStateEntry<K extends GameId = GameId> = {
  [Id in K]: { gameId: Id; state: GamePlayerView<Id> };
}[K];

/** 改名前に保存したルーム・招待・お気に入りを読み込むときだけ旧IDを変換する。 */
export function resolveStoredGameId(id: string): string {
  return id === "mujinto" ? hellapagosDefinition.id : id;
}

export function isGameId(id: string): id is GameId {
  return Object.hasOwn(games, id);
}

export function getGameDefinition<K extends GameId>(id: K): GameDefinitionMap[K];
export function getGameDefinition(id: string): GameDefinition | undefined;
export function getGameDefinition(id: string): GameDefinition | undefined {
  return isGameId(id) ? games[id] : undefined;
}

export function getAllGames(): GameDefinition[] {
  return Object.values(games);
}
