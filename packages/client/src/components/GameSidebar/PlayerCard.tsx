import type { BgPattern } from "@bodobako/shared";
import { isSvgBgPattern } from "@bodobako/shared";
import { Bot } from "lucide-react";
import type { ReactNode } from "react";
import { PLAYER_COLORS } from "../../lib/color";
import { bgPatternStyleForCard, svgPatternOverlayStyle } from "../../lib/patternStyle";
import { Avatar } from "../ui/Avatar";

export interface PlayerSlotProps {
  playerId: string;
  isMe: boolean;
  isCurrentPlayer: boolean | null; // null = ターン概念なし（ハイライトなし）
}

interface PlayerCardProps {
  /** 待機室と再戦希望者一覧ではアイコンと名前を1行にまとめる。 */
  compact?: boolean;
  isHost?: boolean;
  isCpu?: boolean;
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
  /** 登録画像の代替テキスト */
  avatarDisplayName?: string;
  /** アバタークリック時のコールバック */
  onAvatarClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  infoOpen?: boolean;
  /** false の場合はオフライン（退出済み）表示 */
  isOnline?: boolean;
  children?: ReactNode;
}

export function PlayerCard({
  compact,
  isHost,
  isCpu,
  playerName,
  colorIndex,
  accentColor: accentColorOverride,
  bgPattern,
  isMe,
  isCurrentPlayer,
  photoURL,
  avatarDisplayName,
  onAvatarClick,
  infoOpen,
  isOnline,
  children,
}: PlayerCardProps) {
  const accentColor = accentColorOverride ?? PLAYER_COLORS[colorIndex % PLAYER_COLORS.length];
  const isCurrent = isCurrentPlayer === true;
  const cardStyle = {
    "--bb-seat-color": accentColor,
    ...bgPatternStyleForCard(bgPattern),
  };
  const overlay = bgPattern && isSvgBgPattern(bgPattern) && (
    <div
      className="bb-seat-pattern absolute inset-0 pointer-events-none"
      style={svgPatternOverlayStyle(bgPattern) ?? undefined}
      aria-hidden="true"
    />
  );

  const avatar = (
    <span className="bb-seat-photo">
      {isCpu ? (
        <span className="bb-avatar grid size-8 place-items-center rounded-full" role="img" aria-label="CPU">
          <Bot size={20} aria-hidden />
        </span>
      ) : (
        <Avatar variant="account" photoURL={photoURL} displayName={avatarDisplayName ?? playerName} />
      )}
    </span>
  );

  if (compact) {
    return (
      <div className="bb-seat-row relative border-b border-[var(--line)] px-1" style={cardStyle}>
        {overlay}
        <div className="relative flex min-h-11 items-center gap-3 text-left text-sm">
          {avatar}
          <strong className="min-w-0 text-balance [overflow-wrap:anywhere]">{playerName}</strong>
          {isMe && <span className="bb-muted shrink-0 text-xs">あなた</span>}
          {isHost && <span className="ml-auto shrink-0 text-xs font-bold">ホスト</span>}
        </div>
      </div>
    );
  }

  return (
    <div className="bb-seat" aria-current={isCurrent || undefined} style={cardStyle}>
      {overlay}
      <div className="relative flex items-center gap-3">
        {onAvatarClick && !isCpu ? (
          <button
            type="button"
            className="bb-seat-avatar"
            onClick={onAvatarClick}
            aria-label={`${playerName} の情報を表示`}
            aria-haspopup="dialog"
            aria-expanded={infoOpen}
          >
            {avatar}
          </button>
        ) : avatar}
        <span className="flex-1 truncate text-sm font-bold" title={playerName}>{playerName}</span>
        {isOnline === false && <span className="bb-muted shrink-0 text-xs">退出済み</span>}
        {isMe && <span className="bb-muted shrink-0 text-xs">あなた</span>}
        {isCurrent && <span className="bb-seat-turn">手番</span>}
      </div>
      {children && <div className="bb-seat-detail relative mt-2">{children}</div>}
    </div>
  );
}
