/**
 * ブロックス UI インタラクション状態管理フック
 *
 * ピース選択・バリアント（回転/反転）・ホバー・配置確定を管理する。
 * getValidPlacements は重い処理のため useMemo で state/selectedPieceId が
 * 変わった時だけ再計算する。
 */

import type { BlokusMove, BlokusState, PieceDefinition } from "@bodobako/shared";
import { PIECES, getCurrentPlayerId, getValidPlacements } from "@bodobako/shared";
import { usePlacement } from "./usePlacement";

// ---------------------------------------------------------------------------
// バリアント変換ユーティリティ
// ---------------------------------------------------------------------------

/**
 * バリアントのセル配列を正規化キーに変換。
 * 平行移動で min=(0,0) にし、重心最寄りセルを中心として相対座標化した後、
 * ソートしてキー文字列を生成する。
 * これにより、同じ形状のバリアントは同じキーになる。
 */
function variantKey(cells: readonly (readonly [number, number])[]): string {
  if (cells.length === 0) return "";

  // min=(0,0) に平行移動
  const minR = Math.min(...cells.map(([dr]) => dr));
  const minC = Math.min(...cells.map(([, dc]) => dc));
  const shifted = cells.map(([dr, dc]) => [dr - minR, dc - minC] as [number, number]);
  const sorted = [...shifted].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  // 重心最寄りセルを中心として選択
  const n = sorted.length;
  const cr = sorted.reduce((s, [r]) => s + r, 0) / n;
  const cc = sorted.reduce((s, [, c]) => s + c, 0) / n;
  let center = sorted[0];
  let bestDist = Infinity;
  for (const cell of sorted) {
    const d = (cell[0] - cr) ** 2 + (cell[1] - cc) ** 2;
    if (
      d < bestDist ||
      (d === bestDist &&
        (cell[0] < center[0] || (cell[0] === center[0] && cell[1] < center[1])))
    ) {
      bestDist = d;
      center = cell;
    }
  }

  const relative = sorted.map(([r, c]) => [r - center[0], c - center[1]] as [number, number]);
  return relative.map(([r, c]) => `${r},${c}`).join("|");
}

/**
 * 変換関数を適用して一致するバリアントのインデックスを返す。
 * 一致しない場合（対称ピース等）は元のインデックスをそのまま返す。
 */
function findVariantByTransform(
  piece: PieceDefinition,
  variantIndex: number,
  transform: (cells: readonly (readonly [number, number])[]) => [number, number][],
): number {
  const cells = piece.variants[variantIndex].cells;
  const transformed = transform(cells);
  const key = variantKey(transformed);
  const idx = piece.variants.findIndex((v) => variantKey(v.cells) === key);
  return idx === -1 ? variantIndex : idx;
}

// ---------------------------------------------------------------------------
// フック本体
// ---------------------------------------------------------------------------

interface UseBlokusInteractionParams {
  state: BlokusState;
  playerId: string;
  compact: boolean;
  sendMove: (move: BlokusMove) => void;
}

export function useBlokusInteraction({ state, playerId, compact, sendMove }: UseBlokusInteractionParams) {
  return usePlacement({
    state, compact, sendMove,
    isMyTurn: !state.finished && getCurrentPlayerId(state) === playerId,
    pieces: PIECES,
    getPlacements: getValidPlacements,
    rotate: (piece, i) => findVariantByTransform(piece, i, cells => cells.map(([r, c]) => [c, -r])),
    flip: (piece, i) => findVariantByTransform(piece, i, cells => cells.map(([r, c]) => [r, -c])),
  });
}
