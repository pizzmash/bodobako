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

function scaledOutline(cells: readonly Cell[], side: number, parity?: 0 | 1): Point[] {
  const dx = parity === undefined ? side : side / 2;
  const dy = parity === undefined ? side : side * Math.sqrt(3) / 2;
  return pieceOutline(cells, parity).map(([x, y]) => [x * dx, y * dy]);
}

const position = ([x, y]: Point) => `${x.toFixed(2)},${y.toFixed(2)}`;
const between = ([x, y]: Point, [u, v]: Point, t: number): Point => [x + (u - x) * t, y + (v - y) * t];
const cornerRatio = .12;
const bevelRatio = .065;

function roundedPath(points: Point[]) {
  return points.map((p, i) => {
    const prev = points[(i + points.length - 1) % points.length];
    const next = points[(i + 1) % points.length];
    const start = between(p, prev, cornerRatio);
    const end = between(p, next, cornerRatio);
    return `${i ? "L" : "M"}${position(start)}Q${position(p)} ${position(end)}`;
  }).join("") + "Z";
}

/** 盤・仮置き・直前の強調・手持ち・ログで共通の、角だけ丸めた閉じた輪郭。 */
export function piecePath(cells: readonly Cell[], side: number, parity?: 0 | 1) {
  return roundedPath(scaledOutline(cells, side, parity));
}

/** 隣り合う辺を同じ幅だけ内側に移し、交点を丸める。角の中央で明暗を切り替える。 */
function insetCorner([x, y]: Point, [ax, ay]: Point, [bx, by]: Point, side: number, inset: number) {
  // 時計回りの単位接線 a, b の右法線を足し、両辺からの距離が inset になるようにする。
  const offset = inset / (1 + ax * bx + ay * by);
  const cx = x - (ay + by) * offset;
  const cy = y + (ax + bx) * offset;
  const radius = Math.max(0, cornerRatio * side - (ax * by - ay * bx) * offset);
  const start: Point = [cx - ax * radius, cy - ay * radius];
  const end: Point = [cx + bx * radius, cy + by * radius];
  // 二次ベジェを半分に分け、前後の辺が同じ点で接するようにする。
  const before = between(start, [cx, cy], .5);
  const after = between(end, [cx, cy], .5);
  return {
    start: position(start), before: position(before), mid: position(between(before, after, .5)),
    after: position(after), end: position(end),
  };
}

/** 配置済みの駒だけ、境界線の内側にマスの大きさに比例した面取りを付ける。 */
export function placedPieceShape(cells: readonly Cell[], side: number, border: number, parity?: 0 | 1) {
  const points = scaledOutline(cells, side, parity);
  const tangents = points.map(([x, y], i): Point => {
    const [u, v] = points[(i + 1) % points.length];
    return [(u - x) / side, (v - y) / side];
  });
  const corners = points.map((p, i) => {
    const prev = tangents[(i + points.length - 1) % points.length];
    const next = tangents[i];
    return {
      outer: insetCorner(p, prev, next, side, border / 2),
      inner: insetCorner(p, prev, next, side, border / 2 + side * bevelRatio),
    };
  });
  const bevels = new Map<number, string>();
  tangents.forEach(([dx, dy], i) => {
    // 外向き法線 (dy, -dx) と左上の光の内積。同じ向きの辺は同じ濃さで一度に描く。
    const light = .82 * dx - .57 * dy;
    const shade = Math.round(light * (light > 0 ? 44 : 29)) / 100;
    // 外側の辺を進み、内側の辺を逆向きに戻って細い帯を閉じる。
    const { outer: from, inner: innerFrom } = corners[i];
    const { outer: to, inner: innerTo } = corners[(i + 1) % corners.length];
    const strip = `M${from.mid}Q${from.after} ${from.end}L${to.start}Q${to.before} ${to.mid}` +
      `L${innerTo.mid}Q${innerTo.before} ${innerTo.start}L${innerFrom.end}Q${innerFrom.after} ${innerFrom.mid}Z`;
    bevels.set(shade, (bevels.get(shade) ?? "") + strip);
  });
  return { path: roundedPath(points), bevels };
}
