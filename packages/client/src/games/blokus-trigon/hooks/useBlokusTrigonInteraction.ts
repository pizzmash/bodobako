/**
 * ブロックストライゴン UI インタラクション状態管理フック
 *
 * ピース選択・バリアント（60°回転/反転）・ホバー・配置確定を管理する。
 * 回転/反転は二面体群 D6 の演算で transformIndex を更新し、
 * サーバー側で事前計算された transformToVariant テーブルで variantIndex を得る。
 */

import type { BlokusTrigonMove, BlokusTrigonState } from "@bodobako/shared";
import {
  TRIGON_PIECES,
  trigonGetCurrentPlayerId,
  trigonGetValidPlacements,
} from "@bodobako/shared";
import { usePlacement } from "../../blokus/hooks/usePlacement";

// ---------------------------------------------------------------------------
// 二面体群 D6 の演算ユーティリティ
// ---------------------------------------------------------------------------
// transformIndex = rot * 2 + flip  (rot: 0-5, flip: 0-1)
//
// バリアント生成の変換順: flip → rotate
//   g(rot, 0) = r^rot ∘ id   （回転のみ）
//   g(rot, 1) = r^rot ∘ f    （反転してから回転）
//
// pieces.ts の rotatePt は数学座標（y上向き）基準の CCW 回転行列のため、
// スクリーン座標（y下向き）では実際には CCW に見える。
// CW に見せるには rot を 1 減らす（= rot+5 mod 6）。
//
// ユーザー CW 回転 = r^(-1) ∘ g(rot, flip):
//   = r^(rot-1) ∘ f^flip  →  (rot+5 mod 6, flip)  ← flip に依らず同じ
//
// ユーザー反転 = f ∘ g(rot, flip):
//   f ∘ r^rot ∘ f^flip
//   f ∘ r = r^(-1) ∘ f を rot 回適用: f ∘ r^rot = r^(-rot) ∘ f
//   = r^(-rot) ∘ f^(1+flip)  →  ((6-rot) mod 6, 1-flip)

/** スクリーン上で 60° CW 回転後の transformIndex を返す */
function d6Rotate(ti: number): number {
  const rot = ti >> 1;
  const flip = ti & 1;
  const newRot = (rot + 5) % 6;
  return newRot * 2 + flip;
}

/** 現在表示中のピースを水平反転した後の transformIndex を返す */
function d6Flip(ti: number): number {
  const rot = ti >> 1;
  const flip = ti & 1;
  const newRot = (6 - rot) % 6;
  const newFlip = 1 - flip;
  return newRot * 2 + newFlip;
}

// ---------------------------------------------------------------------------
// フック本体
// ---------------------------------------------------------------------------

interface Params {
  state: BlokusTrigonState;
  playerId: string;
  compact: boolean;
  sendMove: (move: BlokusTrigonMove) => void;
}

export function useBlokusTrigonInteraction({ state, playerId, compact, sendMove }: Params) {
  return usePlacement({
    state, compact, sendMove,
    isMyTurn: !state.finished && trigonGetCurrentPlayerId(state) === playerId,
    pieces: TRIGON_PIECES,
    getPlacements: trigonGetValidPlacements,
    // 対称な形では同じ向きを表す変換のうち最初のものを使う。
    rotate: ({ transformToVariant: map }, i) => map[d6Rotate(map.indexOf(i))],
    flip: ({ transformToVariant: map }, i) => map[d6Flip(map.indexOf(i))],
  });
}
