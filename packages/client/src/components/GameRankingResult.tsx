/**
 * 汎用ゲームリザルト画面（順位表示付き）
 * SonicRestaurantResult から切り出した汎用コンポーネント。
 * renderPlayerDetail でゲーム固有の詳細行を差し込む。
 */

import type { RoomInfo } from "@bodobako/shared";
import clsx from "clsx";
import { PartyPopper, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { useMediaQuery } from "../hooks/useBreakpoint";
import { useGameTabs } from "../hooks/useCompactGame";
import { Z } from "../styles/tokens";
import { RematchConfirmModal } from "./RematchConfirmModal";

const RANK_COLOR: Record<number, string> = {
  1: "#FFD700",
  2: "#C0C0C0",
  3: "#CD7F32",
};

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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const tabs = useGameTabs();
  const landscape = tabs === "right";
  const short = useMediaQuery("(max-height: 700px)");
  const compact = landscape || (short && ranking.length > 4);
  const myRank = ranking.indexOf(playerId) + 1;
  const isWinner = myRank === 1;
  const isHost = playerId === room.hostId;
  const displayPlayers = players ?? room.players;
  const hasRequested = (rematchRequests ?? []).includes(playerId);

  const handleRematchClick = () => {
    onRematchRequest?.();
    setIsModalOpen(true);
  };
  const rematchAction = isHost
    ? onRematchRequest ? handleRematchClick : onRestart
    : hasRequested ? undefined : onRematchRequest;
  const handleConfirm = () => {
    setIsModalOpen(false);
    onRestart();
  };

  return (
    <div className="fixed bg-black/50 backdrop-blur-sm flex items-center justify-center animate-fade-in" style={{ inset: "var(--game-overlay-inset, 0)", zIndex: Z.overlay, paddingRight: "var(--sidebar-right-offset, 0px)" }}>
      <div className={clsx(
        "flex flex-col max-h-[calc(var(--game-height,100dvh)-16px)] bg-white rounded-3xl max-w-[500px] w-[94%] shadow-[0_20px_60px_rgba(0,0,0,0.3)] animate-slide-down",
        compact ? "p-2.5" : "p-4 min-[980px]:p-8",
      )}>
        {/* タイトル */}
        <div className={compact ? "flex items-center justify-center gap-3 mb-1" : "text-center mb-3 min-[980px]:mb-8"}>
          <h2
            className={clsx("font-extrabold m-0", compact ? "text-lg" : "text-2xl min-[980px]:text-4xl mb-2")}
            style={{ color: isWinner ? accentColor : "#374151" }}
          >
            {isWinner ? <><PartyPopper size={compact ? 22 : 32} className="inline mr-2" />優勝！</> : "ゲーム終了"}
          </h2>
          <p className={clsx("font-bold m-0", compact ? "text-sm" : "text-base min-[980px]:text-xl")} style={{ color: accentColor }}>
            あなたは {myRank}位
          </p>
        </div>

        {/* 順位表 */}
        <ol aria-label="最終順位" className={clsx(
          "grid min-h-0 overflow-y-auto overscroll-contain",
          landscape ? "grid-cols-2 gap-x-4" : "grid-cols-1",
          !tabs && "gap-1",
          compact ? "mb-1" : "mb-3 min-[980px]:gap-2 min-[980px]:mb-8",
        )}>
          {ranking.map((id, index) => {
            const player = displayPlayers.find((p) => p.id === id);
            const rank = index + 1;
            const isMe = id === playerId;

            if (tabs) {
              return (
                <li
                  key={id}
                  className={clsx(
                    "flex min-w-0 items-center gap-1.5 border-b border-dashed border-slate-300 text-sm text-slate-800 tabular-nums",
                    compact ? "py-1.5" : "py-3",
                  )}
                >
                  <b className="shrink-0" style={rank === 1 ? { color: accentColor } : undefined}>{rank}位</b>
                  <strong className="truncate">{player?.name || "不明"}</strong>
                  {rank === 1 && <Trophy size={16} className="shrink-0 text-amber-600" aria-hidden />}
                  {isMe && <span className="shrink-0 text-xs font-bold" style={{ color: accentColor }}>あなた</span>}
                  <span className="ml-auto shrink-0 text-xs font-semibold">{renderPlayerDetail(id)}</span>
                </li>
              );
            }

            return (
              <li
                key={id}
                className={clsx(
                  "flex min-w-0 items-center rounded-xl",
                  compact ? "gap-1 px-1 py-0.5" : "gap-2 px-2 py-1.5 min-[980px]:gap-4 min-[980px]:px-4 min-[980px]:py-3",
                )}
                style={{
                  backgroundColor: isMe ? `${accentColor}1A` : "#f9fafb",
                  border: isMe ? `2px solid ${accentColor}` : "2px solid transparent",
                }}
              >
                {/* 順位 */}
                <div className={clsx(
                  "shrink-0 whitespace-nowrap font-extrabold text-center text-gray-600",
                  compact ? "text-sm min-w-8" : "text-2xl min-w-[2.5rem]",
                )}>
                  {!compact && rank <= 3 && <Trophy size={24} color={RANK_COLOR[rank]} className="mx-auto" />}
                  <span className={!compact && rank <= 3 ? "sr-only" : undefined}>{rank}位</span>
                </div>

                {/* プレイヤー情報 */}
                <div className="flex-1 min-w-0">
                  <p className={clsx("flex items-center font-bold text-gray-900 m-0", compact ? "text-sm leading-[18px]" : "text-base")}>
                    <span className="truncate">{player?.name || "不明"}</span>
                    {isMe && (
                      <span className="ml-2 shrink-0 text-xs" style={{ color: accentColor }}>
                        (あなた)
                      </span>
                    )}
                  </p>
                  <p className={clsx("text-gray-600 m-0", compact ? "text-xs" : "text-sm min-[980px]:mt-1")}>{renderPlayerDetail(id)}</p>
                </div>
              </li>
            );
          })}
        </ol>

        {/* ボタン */}
        <div className="flex shrink-0 gap-2 min-[980px]:gap-3 max-[979px]:[&>*]:text-sm">
          {rematchAction ? (
            <button
              onClick={rematchAction}
              className="flex-1 py-3.5 text-white border-0 rounded-xl text-base font-bold cursor-pointer transition-opacity hover:opacity-85"
              style={{ backgroundColor: accentColor }}
            >
              {isHost ? "もう一度プレイ" : "再戦を希望する"}
            </button>
          ) : (
            <div
              className="flex-1 py-3.5 rounded-xl text-base font-bold border-2 text-center select-none"
              style={{ color: accentColor, borderColor: `${accentColor}55`, backgroundColor: `${accentColor}15` }}
            >
              ホスト待ち...
            </div>
          )}
          <button
            onClick={onLeave}
            className="flex-1 py-3.5 bg-white text-gray-700 border-2 border-gray-200 rounded-xl text-base font-bold cursor-pointer hover:bg-gray-50 transition-colors"
          >
            ロビーに戻る
          </button>
        </div>
        {isModalOpen && (
          <RematchConfirmModal
            rematchRequests={rematchRequests ?? []}
            allPlayers={displayPlayers}
            playerId={playerId}
            minPlayers={minPlayers}
            onConfirm={handleConfirm}
            onClose={() => setIsModalOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
