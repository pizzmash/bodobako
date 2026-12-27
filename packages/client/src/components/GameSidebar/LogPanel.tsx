import type { ReactNode } from "react";
import type { GameLogItem } from "../../hooks/useGameLog";
import { PLAYER_COLORS, playerLabelColor } from "../../lib/color";

function getPlayerColor(
  playerId: string,
  players: { id: string }[],
  playerColorMap?: Record<string, string>,
): string {
  if (playerColorMap?.[playerId]) return playerColorMap[playerId];
  const index = players.findIndex((p) => p.id === playerId);
  if (index < 0) return PLAYER_COLORS[0];
  return PLAYER_COLORS[index % PLAYER_COLORS.length];
}

export function LogPanel({
  logs,
  players,
  playerColorMap,
  renderLogItemExtra,
}: {
  logs: GameLogItem[];
  players: { id: string; name: string }[];
  playerColorMap?: Record<string, string>;
  renderLogItemExtra?: (item: GameLogItem) => ReactNode;
}) {
  return (
    <div className="h-full overflow-y-auto" role="region" aria-label="ゲームログ" tabIndex={0}>
      <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400 mb-3">
        ゲームログ
      </div>
      {logs.length === 0 && (
        <div className="text-xs text-slate-400">
          まだログはありません
        </div>
      )}
      {logs.map((entry) => (
        <div
          key={entry.id}
          className="game-log-entry flex gap-1.5 mb-2 text-xs"
        >
          <span
            className="font-bold shrink-0 max-w-[45%] [overflow-wrap:anywhere]"
            style={{ color: playerLabelColor(getPlayerColor(entry.playerId, players, playerColorMap)) }}
          >
            {entry.playerName}:
          </span>
          <span className="min-w-0 text-slate-500 leading-[1.4] flex items-center gap-1 flex-wrap [overflow-wrap:anywhere]">
            {entry.tag && (
              <span
                className="font-extrabold mr-1.5"
                style={{ color: entry.tagColor ?? "#64748b" }}
              >
                [{entry.tag}]
              </span>
            )}
            {renderLogItemExtra?.(entry)}
            {entry.message}
          </span>
        </div>
      ))}
    </div>
  );
}
