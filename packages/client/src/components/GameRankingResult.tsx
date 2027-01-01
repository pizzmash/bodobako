import type { RoomInfo } from "@bodobako/shared";
import clsx from "clsx";
import { Bot, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { useMediaQuery } from "../hooks/useBreakpoint";
import { useGameTabs } from "../hooks/useCompactGame";
import { Z } from "../styles/tokens";
import { ResultActions } from "./ResultActions";

interface GameRankingResultProps {
  ranking: string[];
  room: RoomInfo;
  playerId: string;
  /** ハイライトカラー（デフォルト: "#ef4444"） */
  accentColor?: string;
  /** プレイヤーリストの上書き（リザルト画面でスナップショットを使う場合） */
  players?: RoomInfo["players"];
  /** プレイヤーごとの詳細行（ゲーム固有の情報） */
  renderPlayerDetail: (playerId: string) => ReactNode;
  onRestart: () => void;
  onLeave: () => void;
  rematchRequests?: string[];
  /** ゲームの最小プレイ人数（GameDefinition.minPlayers）。省略時は 2 */
  minPlayers?: number;
  onRematchRequest?: () => void;
}

export function GameRankingResult({
  ranking,
  room,
  playerId,
  accentColor = "#ef4444",
  players,
  renderPlayerDetail,
  onRestart,
  onLeave,
  rematchRequests,
  minPlayers = 2,
  onRematchRequest,
}: GameRankingResultProps) {
  const tabs = useGameTabs();
  const landscape = tabs === "right";
  const short = useMediaQuery("(max-height: 700px)");
  const compact = landscape || (short && ranking.length > 4);
  const myRank = ranking.indexOf(playerId) + 1;
  const isWinner = myRank === 1;
  const isHost = playerId === room.hostId;
  const displayPlayers = players ?? room.players;

  return (
    <div
      className="fixed flex items-center justify-center bg-black/40"
      style={{ inset: "var(--game-overlay-inset, 0)", zIndex: Z.overlay, paddingRight: "var(--sidebar-right-offset, 0px)" }}
    >
      <div className={clsx(
        "bb bb-result flex max-h-[calc(var(--game-height,100dvh)-16px)] w-[94%] max-w-[500px] flex-col",
        compact ? "gap-1 p-2.5" : "gap-4 p-4 min-[980px]:gap-6 min-[980px]:p-8",
      )}>
        <div className={compact ? "flex items-center justify-center gap-3" : undefined}>
          <h2 className={clsx("font-bold tracking-tight", compact ? "text-lg" : "text-2xl min-[980px]:text-3xl")}>
            {isWinner ? "優勝！" : "ゲーム終了"}
          </h2>
          <p className={compact ? "bb-note" : "bb-muted mt-1"}>あなたは {myRank}位</p>
        </div>
        <ol aria-label="最終順位" className={clsx(
          "grid min-h-0 overflow-y-auto overscroll-contain text-left tabular-nums",
          landscape ? "grid-cols-2 gap-x-3" : "grid-cols-1",
        )}>
          {ranking.map((id, index) => {
            const player = displayPlayers.find((p) => p.id === id);
            const isMe = id === playerId;
            return (
              <li
                key={id}
                className={clsx(
                  "bb-divider flex min-w-0 items-center gap-1.5",
                  compact ? "py-1.5 text-sm" : "py-3 max-[979px]:text-sm min-[980px]:gap-3",
                )}
              >
                <b className="shrink-0">{index + 1}位</b>
                {index === 0 && <Trophy size={18} color={accentColor} className="shrink-0" aria-hidden />}
                {player?.kind === "cpu" && <Bot size={16} className="shrink-0" role="img" aria-label="CPU" />}
                <strong className="truncate" title={player?.name}>{player?.name || "不明"}</strong>
                {isMe && <span className="shrink-0 text-xs font-bold text-[var(--accent)]">あなた</span>}
                <span className="bb-muted ml-auto shrink-0 text-xs min-[980px]:text-sm">{renderPlayerDetail(id)}</span>
              </li>
            );
          })}
        </ol>
        <ResultActions
          isHost={isHost}
          hostLabel="もう一度プレイ"
          playerId={playerId}
          resultPlayers={displayPlayers}
          rematchRequests={rematchRequests}
          minPlayers={minPlayers}
          onRematchRequest={onRematchRequest}
          onRematch={onRestart}
          onLeave={onLeave}
        />
      </div>
    </div>
  );
}
