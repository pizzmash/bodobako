import { isUpTriangle } from "@bodobako/shared";

type Cell = readonly [row: number, col: number];
type Point = readonly [x: number, y: number];
type PlacedPiece = { colorIndex: number; cells: readonly Cell[] };

/** 同じ色の別ピースは頂点でしか接しない。辺でつながるマスを1手ずつに分ける。 */
export function placedPieces(grid: number[][], trigon: boolean, lastMove?: PlacedPiece) {
  const remaining = grid.map(row => row.slice());
  // 直前の駒だけは全マスの記録がある。外周の強調が隣の駒に隠れないよう最後に描く。
  lastMove?.cells.forEach(([r, c]) => { remaining[r][c] = 0; });
  const pieces: PlacedPiece[] = [];
  remaining.forEach((row, r) => row.forEach((value, c) => {
    if (value <= 0) return;
    const cells: Cell[] = [[r, c]];
    row[c] = 0;
    const visit = (y: number, x: number) => {
      if (remaining[y]?.[x] !== value) return;
      remaining[y][x] = 0;
      cells.push([y, x]);
    };
    for (const [y, x] of cells) {
      visit(y, x - 1);
      visit(y, x + 1);
      if (!trigon || isUpTriangle(y, x)) visit(y + 1, x);
      if (!trigon || !isUpTriangle(y, x)) visit(y - 1, x);
    }
    pieces.push({ colorIndex: value - 1, cells });
  }));
  if (lastMove) pieces.push(lastMove);
  return pieces;
}

/** 三角形の横座標は半辺単位。整数の格子上で時計回りに辺を列挙する。 */
function vertices([r, c]: Cell, parity?: 0 | 1): Point[] {
  if (parity === undefined) return [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]];
  return isUpTriangle(r, c + parity)
    ? [[c + 1, r], [c + 2, r + 1], [c, r + 1]]
    : [[c, r], [c + 2, r], [c + 1, r + 1]];
}

/** 逆向きに重なる内部の辺を取り除き、残った外周を一筆でたどる。 */
export function pieceOutline(cells: readonly Cell[], parity?: 0 | 1): Point[] {
  const edges = new Map<string, [Point, Point]>();
  for (const cell of cells) {
    const corners = vertices(cell, parity);
    corners.forEach((from, i) => {
      const to = corners[(i + 1) % corners.length];
      if (!edges.delete(`${to}:${from}`)) edges.set(`${from}:${to}`, [from, to]);
    });
  }
  const next = new Map(Array.from(edges.values(), ([a, b]) => [a.toString(), b]));
  const points: Point[] = [];
  let key = next.keys().next().value;
  while (key !== undefined && next.has(key)) {
    const point = next.get(key)!;
    points.push(point);
    next.delete(key);
    key = point.toString();
  }
  return points;
}

/** 盤・仮置き・直前の強調・手持ち・ログで共通の、角だけ丸めた閉じた輪郭。 */
export function piecePath(cells: readonly Cell[], side: number, parity?: 0 | 1) {
  const dx = parity === undefined ? side : side / 2;
  const dy = parity === undefined ? side : side * Math.sqrt(3) / 2;
  const points = pieceOutline(cells, parity);
  const position = ([x, y]: Point, [u, v]: Point, t = 0) =>
    `${((x + (u - x) * t) * dx).toFixed(2)},${((y + (v - y) * t) * dy).toFixed(2)}`;
  return points.map((p, i) => {
    const prev = points[(i + points.length - 1) % points.length];
    const next = points[(i + 1) % points.length];
    return `${i ? "L" : "M"}${position(p, prev, .12)}Q${position(p, p)} ${position(p, next, .12)}`;
  }).join("") + "Z";
}
