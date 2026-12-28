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
      <h2 className="text-base font-bold mb-3">
        ゲームログ
      </h2>
      {logs.length === 0 && (
        <div className="bb-note">
          まだログはありません
        </div>
      )}
      {logs.map((entry) => (
        <div
          key={entry.id}
          className="game-log-entry flex gap-2 mb-3 text-[13px]"
        >
          <span
            className="font-bold shrink-0 max-w-[40%] [overflow-wrap:anywhere]"
          >
            <span
              className="mr-1.5 inline-block size-2 rounded-full"
              style={{ backgroundColor: getPlayerColor(entry.playerId, players, playerColorMap) }}
              aria-hidden
            />
            {entry.playerName}
          </span>
          <span className="bb-muted min-w-0 leading-relaxed flex items-center gap-1 flex-wrap [overflow-wrap:anywhere]">
            {entry.tag && (
              <span
                className="font-extrabold mr-1.5"
                style={{ color: playerLabelColor(entry.tagColor ?? "#64748b") }}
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
