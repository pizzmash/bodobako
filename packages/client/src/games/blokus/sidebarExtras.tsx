import { PIECES, TRIGON_PIECES } from "@bodobako/shared";
import type { GameLogItem } from "../../hooks/useGameLog";
import { BlokusPieceThumbnail } from "./BlokusPieceThumbnail";
import { BLOKUS_COLORS, type TableState } from "./constants";

export function getBlokusPlayerColorMap(state: TableState): Record<string, string> {
  const map: Record<string, string> = {};
  state.playerIds.forEach((id, index) => {
    const ci = state.colorOwner.indexOf(index);
    if (ci >= 0) map[id] = BLOKUS_COLORS[ci].fill;
  });
  return map;
}

export function renderBlokusLogItemExtra(item: GameLogItem, trigon = false) {
  const { pieceId, colorIndex } = item.metadata ?? {};
  if (typeof pieceId !== "number" || typeof colorIndex !== "number") return null;
  const variant = (trigon ? TRIGON_PIECES : PIECES)[pieceId]?.variants[0];
  if (!variant) return null;
  return <BlokusPieceThumbnail variant={variant} color={BLOKUS_COLORS[colorIndex]?.fill ?? "#888"} />;
}
