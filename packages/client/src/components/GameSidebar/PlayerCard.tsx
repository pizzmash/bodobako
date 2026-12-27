import type { BgPattern } from "@bodobako/shared";
import { isSvgBgPattern } from "@bodobako/shared";
import type { CSSProperties, ReactNode } from "react";
import { PLAYER_COLORS, playerLabelColor, withAlpha } from "../../lib/color";
import { bgPatternStyleForCard, svgPatternOverlayStyle } from "../../lib/patternStyle";
import { Avatar } from "../ui/Avatar";

export interface PlayerSlotProps {
  playerId: string;
  isMe: boolean;
  isCurrentPlayer: boolean | null; // null = ターン概念なし（ハイライトなし）
}

interface PlayerCardProps {
  /** スマホの再戦希望者一覧でのみ、名前だけの行にする。 */
  compact?: boolean;
  playerId: string;
  playerName: string;
  colorIndex: number;
  /** ゲーム固有の色（指定時は PLAYER_COLORS[colorIndex] より優先） */
  accentColor?: string;
  /** プレイヤーカード背景パターン */
  bgPattern?: BgPattern;
  isMe: boolean;
  isCurrentPlayer: boolean | null;
  /** アバター画像URL（ログイン済みプレイヤー） */
  photoURL?: string;
  /** アバターのフォールバックテキスト */
  avatarDisplayName?: string;
  /** アバタークリック時のコールバック */
  onAvatarClick?: (event: React.MouseEvent) => void;
  /** false の場合はオフライン（退出済み）表示 */
  isOnline?: boolean;
  children?: ReactNode;
}

/** 写真を設定していない席は、プレイヤー色の木ごまで表す。 */
function PlayerPawn({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 32 36" width={32} height={36} className="shrink-0" aria-hidden>
      <ellipse cx="16" cy="31" rx="12" ry="3.2" fill="#17233d19" />
      <path d="M12 16a7.4 7.4 0 1 1 8 0c0 5 2 9 5.5 12q2 4-9.5 4T6.5 28C10 25 12 21 12 16Z"
        fill={color} stroke="#2536564d" strokeWidth="1.2" />
      <path d="M21 5q7 6-1 11 0 7 6 13-5 4-18 2 16-2 11-6-3-5-2-10 7-4 4-10Z" fill="#14152a33" />
      <path d="M12 10q0-3 3-3m-1 12-2 6" stroke="white" strokeLinecap="round" strokeWidth="2.5" opacity=".6" />
    </svg>
  );
}

export function PlayerCard({
  compact,
  playerName,
  colorIndex,
  accentColor: accentColorOverride,
  bgPattern,
  isMe,
  isCurrentPlayer,
  photoURL,
  avatarDisplayName,
  onAvatarClick,
  isOnline,
  children,
}: PlayerCardProps) {
  const accentColor = accentColorOverride ?? PLAYER_COLORS[colorIndex % PLAYER_COLORS.length];
  const isCurrent = isCurrentPlayer === true;
  const pattern = bgPatternStyleForCard(bgPattern, accentColor);
  const overlay = bgPattern && isSvgBgPattern(bgPattern) && (
    <div
      className="absolute inset-0 pointer-events-none"
      style={svgPatternOverlayStyle(bgPattern) ?? undefined}
      aria-hidden="true"
    />
  );

  if (compact) {
    return (
      <div className="relative border-b border-slate-200 px-1" style={pattern}>
        {overlay}
        <span className="flex min-h-11 w-full items-center gap-2 text-left text-sm text-slate-800">
          {photoURL ? (
            <span className="shrink-0 rounded-full" style={{ boxShadow: `0 0 0 2px ${accentColor}` }}>
              <Avatar photoURL={photoURL} displayName={avatarDisplayName ?? playerName} size={32} />
            </span>
          ) : <PlayerPawn color={accentColor} />}
          <strong className="truncate">{playerName}</strong>
          {isMe && <span className="shrink-0 text-xs text-slate-600">あなた</span>}
        </span>
      </div>
    );
  }

  const cardStyle: CSSProperties = {
    borderLeft: `4px solid ${accentColor}`,
    backgroundColor: withAlpha(accentColor, 0.04),
    boxShadow: isCurrent
      ? `0 0 0 1.5px ${withAlpha(accentColor, 0.5)}, 0 3px 10px ${withAlpha(accentColor, 0.25)}`
      : "0 1px 4px rgba(0,0,0,0.07)",
    ...pattern,
    ...(isCurrent
      ? ({
          animation: "player-card-glow 2s ease-in-out infinite",
          "--card-glow-ring": withAlpha(accentColor, 0.5),
          "--card-glow-shadow": withAlpha(accentColor, 0.25),
        } as CSSProperties)
      : {}),
  };

  return (
    <div
      className={`relative rounded-xl mb-2 px-3 py-2.5 overflow-hidden transition-[box-shadow,transform,opacity] duration-300 ease-in-out${isOnline === false ? " opacity-50" : ""}`}
      style={cardStyle}
    >
      {overlay}
      {/* 名前行 */}
      <div className="relative flex items-center gap-2">
        {/* 32pxのアバターの配置を保ったまま、タッチ時の操作範囲を44pxにする。 */}
        <button
          type="button"
          className="p-0 [@media(pointer:coarse)]:-m-1.5 [@media(pointer:coarse)]:p-1.5 rounded-full border-0 bg-transparent cursor-pointer flex-shrink-0 hover:opacity-80 transition-opacity"
          onClick={onAvatarClick}
          aria-label={`${playerName} の情報を表示`}
        >
          <Avatar
            photoURL={photoURL}
            displayName={avatarDisplayName ?? playerName}
            size={32}
          />
        </button>

        {/* プレイヤー名 */}
        <span
          className="text-[0.875rem] font-bold truncate flex-1 leading-tight"
          style={{ color: playerLabelColor(accentColor) }}
          title={playerName}
        >
          {playerName}
        </span>

        {/* あなたバッジ */}
        {isMe && (
          <span
            className="text-[0.7rem] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0"
            style={{
              background: withAlpha(accentColor, 0.15),
              color: playerLabelColor(accentColor),
            }}
          >
            あなた
          </span>
        )}
        {/* 退出済みバッジ */}
        {isOnline === false && (
          <span className="text-[0.7rem] font-bold px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-500 flex-shrink-0">
            退出済み
          </span>
        )}
      </div>

      {/* ゲーム固有コンテンツスロット */}
      {children && <div className="relative mt-2">{children}</div>}
    </div>
  );
}
