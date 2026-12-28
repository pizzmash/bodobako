/** チップの識別子は色の一文字と印刷値。歩数・位置・評価点とは別に扱う。 */
export const bookColors = ["緑", "青", "赤", "黄", "紫"] as const;
export type BookColor = (typeof bookColors)[number];
export const market = ["橙", "黒", ...bookColors] as const;
export type Color = "白" | (typeof market)[number];
export type Edition = 1 | 2 | 3 | 4;
export type Books = Record<BookColor, Edition>;
export interface Settings {
  first: number;
  tubes: boolean;
  simultaneous: boolean;
  books: Books;
}
export const defaults: Settings = {
  first: 0,
  tubes: false,
  simultaneous: false,
  books: { 緑: 1, 青: 1, 赤: 1, 黄: 1, 紫: 1 },
};
export const materials = {
  白: "破裂豆",
  橙: "カボチャ",
  黒: "ドクロガ",
  緑: "十字グモ",
  青: "カラスの頭骨",
  赤: "ベニテングタケ",
  黄: "マンドラゴラ",
  紫: "幽霊の吐息",
};
export const supply = {
  白1: 20,
  白2: 8,
  白3: 4,
  橙1: 20,
  黒1: 18,
  緑1: 15,
  緑2: 10,
  緑4: 13,
  青1: 14,
  青2: 10,
  青4: 10,
  赤1: 12,
  赤2: 8,
  赤4: 10,
  黄1: 13,
  黄2: 6,
  黄4: 10,
  紫1: 15,
};
export type Chip = keyof typeof supply;
export const chips = Object.keys(supply) as Chip[];
export const startBag: Chip[] = ["白1", "白1", "白1", "白1", "白2", "白2", "白3", "橙1", "緑1"];
export function color(chip: Chip) {
  return chip[0] as Color;
}
export function colorName(c: Color) {
  return c === "橙" ? "オレンジ" : c;
}
export function chipName(chip: Chip) {
  return colorName(color(chip)) + chip[1];
}
export function value(chip: Chip) {
  return Number(chip[1]);
}
export function isChip(chip: unknown): chip is Chip {
  return typeof chip === "string" && Object.hasOwn(supply, chip);
}
export function unlock(c: Color) {
  return c === "黄" ? 2 : c === "紫" ? 3 : 1;
}
export function upgraded(chip: Chip, jump = false): Chip | null {
  const c = color(chip);
  if (!["緑", "青", "赤", "黄"].includes(c) || value(chip) === 4) return null;
  return (c + (jump || value(chip) === 2 ? 4 : 2)) as Chip;
}

const prices = {
  緑: [
    [4, 8, 14],
    [6, 11, 18],
    [6, 11, 21],
    [4, 8, 14],
  ],
  青: [
    [5, 10, 19],
    [5, 10, 19],
    [4, 8, 14],
    [5, 10, 19],
  ],
  赤: [
    [6, 10, 16],
    [4, 8, 14],
    [5, 9, 15],
    [7, 11, 17],
  ],
  黄: [
    [8, 12, 18],
    [9, 13, 19],
    [8, 12, 18],
    [8, 12, 18],
  ],
  紫: [[9], [12], [10], [11]],
};
export function price(books: Books, chip: Chip): number {
  const c = color(chip);
  if (c === "白") return Infinity;
  if (c === "橙") return 3;
  if (c === "黒") return 10;
  return prices[c][books[c] - 1][[1, 2, 4].indexOf(value(chip))];
}
export const tubeRewards: (number | Chip | "ルビー")[] = [
  0,
  "ルビー",
  1,
  "青1",
  2,
  "黒1",
  2,
  "赤2",
  3,
  "紫1",
  3,
  "黄4",
  4,
];
export const dieFaces = ["1点", "1点", "2点", "ルビー", "橙1", "雫"] as const;
export type Face = (typeof dieFaces)[number];

const marks = [5, 9, 13, 16, 20, 24, 28, 30, 34, 36, 40, 42, 46, 50, 52];
const points = [
  0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 10,
  10, 10, 11, 11, 11, 12, 12, 12, 12, 13, 13, 13, 14, 14, 15,
];
// #52 は最後の置き場。#53 は判定専用の木べら。
export const track = points.map((vp, pos) => ({
  pos,
  vp,
  coins: pos <= 15 ? pos : pos === 53 ? 35 : 15 + Math.floor((pos - 15) / 2),
  ruby: marks.includes(pos),
}));
export const boundaries = [1, 4, 7, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48];
export function seal(score: number) {
  return Math.max(0, Math.floor((score - 1) / 50) * 50);
}
function passed(score: number) {
  return Math.floor(score / 50) * boundaries.length + boundaries.filter((b) => b < score % 50).length;
}
export function tails(score: number, leader: number) {
  return Math.max(0, passed(leader) - passed(score));
}

export const fortuneNames = [
  "",
  "賢い選択",
  "満ちる鍋",
  "施し",
  "少なさの妙",
  "三つに一つ",
  "物々交換",
  "幸先のよい朝",
  "ダイスを振れ",
  "好機到来",
  "初心者の援助",
  "贅沢な生活",
  "ネズミの大群",
  "今のうちに",
  "ネズミは味方",
  "絶妙な調合",
  "幸運の星",
  "ひときわ輝く",
  "隣の失敗",
  "よくかき混ぜて",
  "鍋いっぱい",
  "二度目の機会",
  "強力な材料",
  "カボチャ祭り",
  "魔法の薬",
];
export function fortuneLabel(n: number) {
  return `F${String(n).padStart(2, "0")}　${fortuneNames[n]}`;
}
export const seatLetter = (i: number) => "ABCD"[i];
export const phases = {
  setup: "設定",
  fortune: "幸運",
  compare: "幸運",
  rats: "しっぽ",
  brew: "調合",
  signal: "合図",
  resolve: "公開",
  after: "停止後",
  reds: "保留の赤",
  dice: "A ダイス",
  black: "B 黒",
  green: "B 緑",
  purple: "B 紫",
  marks: "C ルビー",
  rights: "D・E 選択",
  points: "D 勝利点",
  buy: "E 購入",
  endCard: "F 幸運",
  rubies: "F ルビー",
  finished: "終了",
};
export type Phase = keyof typeof phases;
