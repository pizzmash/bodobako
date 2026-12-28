import { createCanvas, loadImage, type Canvas } from "@napi-rs/canvas";
import { q } from "../game.js";

export const pieces = {
  keys: [
    ...q.chips,
    ...["seat", "drop", "rat"].flatMap((k) => [0, 1, 2, 3].map((i) => k + i)),
    ...[...new Set(q.dieFaces)].map((face) => "face" + face),
  ],
  size: 240,
  columns: 6,
};

export type Pieces = Map<string, Canvas>;

// 盤面を録画しない図解カットでも、チップを描き直さずに使う。
export async function readPieces(path: string): Promise<Pieces> {
  const { keys, size, columns } = pieces;
  const img = await loadImage(path);
  const side = size * 2;
  if (img.width !== side * columns || img.height !== side * Math.ceil(keys.length / columns))
    throw Error("材料の画像サイズが変わっています");
  const bank: Pieces = new Map();
  keys.forEach((key, i) => {
    const c = createCanvas(side, side);
    const g = c.getContext("2d");
    g.drawImage(img, (i % columns) * side, Math.floor(i / columns) * side, side, side, 0, 0, side, side);
    const alpha = (x: number, y: number) => g.getImageData(x, y, 1, 1).data[3];
    if (alpha(side / 2, side / 2) < 200 || alpha(0, 0) !== 0) throw Error("材料の切り出しを確認してください " + key);
    bank.set(key, c);
  });
  return bank;
}
