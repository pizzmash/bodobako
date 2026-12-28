import { getGameDefinition } from "@bodobako/shared";
import clsx from "clsx";
import { Pencil, Volume2, VolumeX } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useRoom } from "../context/RoomContext";
import { getGameUI } from "../games/registry";
import { useIsMobile } from "../hooks/useIsMobile";
import { useSoundSettings } from "../hooks/useSoundSettings";
import { MAX_PLAYER_NAME_LENGTH } from "../lib/constants";
import { Z } from "../styles/tokens";
import { ThemePicker } from "./AppHeader/ThemePicker";
import { Avatar } from "./ui/Avatar";
import { GoogleSignIn } from "./ui/GoogleSignIn";

interface AppHeaderProps {
  onMenuClick: () => void;
  directEntry?: boolean;
}

export function AppHeader({ onMenuClick, directEntry }: AppHeaderProps) {
  const { room, playerName, setPlayerName } = useRoom();
  const { firebaseUser, profilePhotoURL } = useAuth();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(playerName);
  const inputRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const { muted, toggleMute } = useSoundSettings(room ? getGameUI(room.gameId)?.mutedByDefault : false);
  const mobile = useIsMobile();
  const gameDef = room ? getGameDefinition(room.gameId) : null;
  const inGame = room?.status === "playing" || room?.status === "finished";
  const canEdit = !room && !firebaseUser;
  const inLobby = !room && !directEntry;

  // 盤面、タブ、プレイヤー欄に同じ実寸を伝える。
  const headerRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const header = headerRef.current!;
    const style = document.documentElement.style;
    const measure = () => style.setProperty("--app-header-height", `${header.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => {
      observer.disconnect();
      style.removeProperty("--app-header-height");
    };
  }, []);

  useEffect(() => {
    if (editing) inputRef.current?.select();
    else if (restoreFocus.current) {
      nameRef.current?.focus();
      restoreFocus.current = false;
    }
  }, [editing]);

  const commitEdit = () => {
    const trimmed = draft.trim();
    if (canEdit && trimmed) setPlayerName(trimmed);
    setEditing(false);
  };

  const brand = (
    <>
      <img alt="" src="/mark.svg" width="26" height="26" />
      <svg viewBox="36 0 94 36" width="68" height="26" role="img" aria-label="ボド箱">
        <use href="/wordmark.svg#wordmark" />
      </svg>
    </>
  );

  return (
    <header
      ref={headerRef}
      className={clsx("bb bb-bar", inGame && "bb-bar-play")}
      style={{ zIndex: Z.header }}
    >
      <div className="bb-bar-row">
        {inLobby
          ? <Link className="bb-brand" to="#lobby">{brand}</Link>
          : <span className="bb-brand">{brand}</span>}

        {inLobby && <Link className="bb-nav-link" to="#games">ゲーム一覧</Link>}
        {room && !mobile && (
          <div className="bb-room-info">
            <span className="truncate font-semibold">{gameDef?.name}</span>
            <span className="bb-code flex items-baseline gap-2 whitespace-nowrap">
              <span className="text-xs font-medium tracking-wide">ROOM</span>
              <span>{room.code}</span>
            </span>
          </div>
        )}

        <ThemePicker />
        {room?.status === "playing" && (
          <button
            type="button"
            className="bb-bar-icon"
            onClick={toggleMute}
            aria-label={muted ? "消音中（クリックで音を出す）" : "音あり（クリックで消音）"}
            title={muted ? "消音中" : "音あり"}
          >
            {muted ? <VolumeX size={19} aria-hidden /> : <Volume2 size={19} aria-hidden />}
          </button>
        )}

        {playerName && (editing && canEdit ? (
          <input
            ref={inputRef}
            className="bb-input bb-name-edit"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" || e.key === "Escape") restoreFocus.current = true;
              if (e.key === "Enter") commitEdit();
              if (e.key === "Escape") setEditing(false);
            }}
            maxLength={MAX_PLAYER_NAME_LENGTH}
            aria-label="プレイヤー名編集"
            type="text"
          />
        ) : (
          <button
            ref={nameRef}
            type="button"
            className="bb-player-name"
            onClick={() => { setDraft(playerName); setEditing(true); }}
            disabled={!canEdit}
            title={canEdit ? "クリックで名前を変更" : playerName}
            aria-label={canEdit ? `名前を変更: ${playerName}` : `プレイヤー: ${playerName}`}
          >
            <span className="truncate">{playerName}</span>
            {canEdit && <Pencil size={14} className="shrink-0" aria-hidden />}
          </button>
        ))}

        {playerName || firebaseUser ? (
          <button
            type="button"
            className="bb-bar-icon"
            onClick={onMenuClick}
            aria-label="アカウントメニューを開く"
            aria-haspopup="dialog"
          >
            <Avatar
              displayName={playerName || firebaseUser?.displayName || ""}
              photoURL={profilePhotoURL ?? firebaseUser?.photoURL ?? undefined}
              size={32}
              variant="account"
            />
          </button>
        ) : <GoogleSignIn compact />}
      </div>
    </header>
  );
}
