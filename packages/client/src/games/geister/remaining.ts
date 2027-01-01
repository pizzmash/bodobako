import type { GamePlayerView } from "@bodobako/shared";

/** 白い相手の駒も、公開済みの捕獲と脱出だけで残数が分かる。 */
export function remaining(pieces: GamePlayerView<"geister">["pieces"], owner: string) {
  const counts = { blue: 4, red: 4 };
  for (const piece of pieces) {
    if (piece.owner === owner && piece.color && (piece.pos === null || piece.pos === -1)) {
      counts[piece.color]--;
    }
  }
  return counts;
}
