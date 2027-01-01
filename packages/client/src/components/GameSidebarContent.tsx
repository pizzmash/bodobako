import { X } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useRoom } from "../context/RoomContext";
import type { GameLogItem } from "../hooks/useGameLog";
import { APP_HEADER_HEIGHT } from "../lib/constants";
import { API_BASE } from "../lib/socket";
import { Z } from "../styles/tokens";
import type { FriendRelation } from "./AppHeader/hooks/useFriendRelations";
import { useFriendRelations } from "./AppHeader/hooks/useFriendRelations";
import type { useGameProfiles } from "./AppHeader/hooks/useParticipantProfiles";
import { LogPanel } from "./GameSidebar/LogPanel";
import type { PlayerSlotProps } from "./GameSidebar/PlayerCard";
import { PlayerCard } from "./GameSidebar/PlayerCard";
import { Action } from "./ui/Action";
import { Avatar } from "./ui/Avatar";

interface GameSidebarContentProps {
  profiles: ReturnType<typeof useGameProfiles>;
  logEntries: GameLogItem[];
  PlayerSlot?: ComponentType<PlayerSlotProps>;
  currentTurnPlayerId: string | null;
  /** ゲーム固有のプレイヤーカラーマップ（playerId → CSS color） */
  playerColorMap?: Record<string, string>;
  seatOrder?: string[];
  /** ログエントリの追加レンダリング（ゲーム固有のSVG等） */
  renderLogItemExtra?: (item: GameLogItem) => ReactNode;
}

export function GameSidebarContent({
  profiles,
  logEntries,
  PlayerSlot,
  currentTurnPlayerId,
  playerColorMap,
  seatOrder,
  renderLogItemExtra,
}: GameSidebarContentProps) {
  const { room, playerId, resultPlayers } = useRoom();
  const { firebaseUser, idToken, cardStyle: myCardStyle } = useAuth();

  const [activePopoverPlayerId, setActivePopoverPlayerId] = useState<string | null>(null);
  const [popoverAnchorTop, setPopoverAnchorTop] = useState(0);
  const [requestingUid, setRequestingUid] = useState<string | null>(null);
  const [approvingUid, setApprovingUid] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLButtonElement>(null);

  const { profilesByUid, setProfile, photoURLs } = profiles;
  const { relationByUid, setRelation } = useFriendRelations(
    room?.players ?? null,
    idToken,
    firebaseUser,
  );

  const activePlayer = useMemo(
    () => (resultPlayers ?? room?.players ?? []).find((p) => p.id === activePopoverPlayerId) ?? null,
    [room, resultPlayers, activePopoverPlayerId],
  );
  const activeUid = activePlayer?.userId ?? "";
  const activeProfile = activeUid ? profilesByUid[activeUid] : null;
  const activeRelation: FriendRelation | null = activeUid
    ? (relationByUid[activeUid] ?? "none")
    : null;

  const closePopover = () => {
    setActivePopoverPlayerId(null);
    avatarRef.current?.focus({ preventScroll: true });
  };

  // 開いた情報へフォーカスを移す。外を選んだ場合はその操作先に留める。
  useEffect(() => {
    if (!activePopoverPlayerId) return;
    popoverRef.current?.focus({ preventScroll: true });
    const onOutside = (event: Event) => {
      const target = event.target as Node;
      if (!popoverRef.current?.contains(target) && !avatarRef.current?.contains(target)) {
        setActivePopoverPlayerId(null);
      }
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
    };
  }, [activePopoverPlayerId]);

  const refreshParticipantStatus = async (targetUid: string) => {
    if (!idToken || !firebaseUser || !room) return;
    try {
      const [profileRes, followingRes, followersRes] = await Promise.all([
        fetch(`${API_BASE}/users/${targetUid}/profile`),
        fetch(`${API_BASE}/users/me/friends`, { headers: { Authorization: `Bearer ${idToken}` } }),
        fetch(`${API_BASE}/users/me/followers`, { headers: { Authorization: `Bearer ${idToken}` } }),
      ]);
      if (profileRes.ok) {
        const profile = await profileRes.json();
        setProfile(targetUid, profile);
      }
      if (!followingRes.ok || !followersRes.ok) return;
      const following = (await followingRes.json()) as Array<{ uid: string }>;
      const followers = (await followersRes.json()) as Array<{ uid: string; isFollowing: boolean }>;
      const followingSet = new Set(following.map((f) => f.uid));
      const followerMap = new Map(followers.map((f) => [f.uid, f.isFollowing]));
      const fi = followerMap.get(targetUid);
      const nextRelation: FriendRelation =
        fi === true
          ? "friend"
          : followingSet.has(targetUid)
            ? "outgoing"
            : followerMap.has(targetUid)
              ? "incoming"
              : "none";
      setRelation(targetUid, nextRelation);
    } catch {
      // ignore
    }
  };

  const sendFriendRequest = async (targetUid: string) => {
    if (!idToken || !targetUid) return;
    setRequestingUid(targetUid);
    setRequestError(null);
    try {
      const res = await fetch(`${API_BASE}/users/me/friend-requests/${targetUid}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setRequestError(err.error ?? "申請に失敗しました");
        return;
      }
      setRelation(targetUid, "outgoing");
    } catch {
      setRequestError("申請に失敗しました");
    } finally {
      setRequestingUid(null);
    }
  };

  const approveFriendRequest = async (targetUid: string) => {
    if (!idToken || !targetUid) return;
    setApprovingUid(targetUid);
    setRequestError(null);
    try {
      const res = await fetch(`${API_BASE}/users/me/friend-requests/${targetUid}/approve`, {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setRequestError(err.error ?? "承認に失敗しました");
        return;
      }
      setRelation(targetUid, "friend");
    } catch {
      setRequestError("承認に失敗しました");
    } finally {
      setApprovingUid(null);
    }
  };

  const handleAvatarClick = (
    player: NonNullable<typeof room>["players"][number],
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    if (activePopoverPlayerId === player.id) return closePopover();
    avatarRef.current = event.currentTarget;
    setPopoverAnchorTop(event.currentTarget.getBoundingClientRect().top);
    setRequestError(null);
    setActivePopoverPlayerId(player.id);
    if (idToken && player.userId && player.userId !== firebaseUser?.uid) {
      void refreshParticipantStatus(player.userId);
    }
  };

  // ユーザー設定カラーをゲーム固有カラーにマージ（ユーザー設定優先）
  const mergedColorMap = useMemo(() => {
    const base: Record<string, string> = { ...(playerColorMap ?? {}) };
    if (!room) return base;
    const ps = (room.status === "finished" && resultPlayers) ? resultPlayers : room.players;
    for (const player of ps) {
      const isMe = player.id === playerId;
      const uid = player.userId;
      const style = isMe ? myCardStyle : (uid ? (profilesByUid[uid]?.cardStyle ?? null) : null);
      if (style?.accentColor) base[player.id] = style.accentColor;
    }
    return base;
  }, [playerColorMap, room, resultPlayers, playerId, myCardStyle, profilesByUid]);

  if (!room) return null;

  const popoverTop = Math.max(APP_HEADER_HEIGHT + 8, popoverAnchorTop);

  return (
    <div data-game-sidebar={room.gameId} className="bb bb-panel">
      {/* プレイヤーリスト */}
      <div>
        <h2 className="mb-3 text-base font-bold">プレイヤー</h2>
        {(() => {
          const players = (room.status === "finished" && resultPlayers) ? resultPlayers : room.players;
          const displayPlayers = seatOrder ? [...players].sort((a, b) => seatOrder.indexOf(a.id) - seatOrder.indexOf(b.id)) : players;
          const livePlayers = room.players;
          return displayPlayers.map((player, index) => {
            const isMe = player.id === playerId;
            const isCurrentPlayer =
              currentTurnPlayerId === null ? null : player.id === currentTurnPlayerId;
            const uid = player.userId;
            const profile = uid ? profilesByUid[uid] : null;
            // ユーザー設定カラー > ゲーム固有カラー > デフォルト（PLAYER_COLORS）の順で優先
            const playerCardStyle = isMe ? myCardStyle : (profile?.cardStyle ?? null);
            const accentColorOverride = playerCardStyle?.accentColor ?? playerColorMap?.[player.id];
            const bgPattern = playerCardStyle?.bgPattern;
            const isOnline = room.status !== "finished"
              ? undefined
              : livePlayers.some((p) => p.id === player.id);
            return (
              <PlayerCard
                key={player.id}
                playerId={player.id}
                playerName={player.name}
                isCpu={player.kind === "cpu"}
                colorIndex={index}
                accentColor={accentColorOverride}
                bgPattern={bgPattern}
                isMe={isMe}
                isCurrentPlayer={isCurrentPlayer}
                photoURL={photoURLs[player.id]}
                avatarDisplayName={profile?.displayName ?? player.name}
                onAvatarClick={(e) => handleAvatarClick(player, e)}
                infoOpen={activePopoverPlayerId === player.id}
                isOnline={isOnline}
              >
                {PlayerSlot && (
                  <PlayerSlot
                    playerId={player.id}
                    isMe={isMe}
                    isCurrentPlayer={isCurrentPlayer}
                  />
                )}
              </PlayerCard>
            );
          });
        })()}
      </div>

      {/* ゲームログ */}
      <div className="bb-divider min-h-32 flex-1 overflow-y-auto pt-4">
        <LogPanel
          logs={logEntries}
          players={room.players}
          playerColorMap={mergedColorMap}
          renderLogItemExtra={renderLogItemExtra}
        />
      </div>

      {/* 参加者ポップオーバー */}
      {activePlayer && (
        <div
          ref={popoverRef}
          className="fixed rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 shadow-lg"
          style={{
            right: "calc(var(--sidebar-right-offset, 0px) + 8px)",
            top: `min(${popoverTop}px, calc(100dvh - 200px))`,
            maxHeight: "calc(100dvh - 140px)",
            overflowY: "auto",
            width: "min(320px, calc(100vw - var(--sidebar-right-offset, 0px) - 16px))",
            zIndex: Z.gameModal,
          }}
          role="dialog"
          tabIndex={-1}
          onKeyDown={(e) => { if (e.key === "Escape") closePopover(); }}
          aria-label="参加者情報"
        >
          <div className="flex items-center gap-3">
            <Avatar
              variant="account"
              photoURL={photoURLs[activePlayer.id]}
              displayName={activeProfile?.displayName ?? activePlayer.name}
              size={40}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold">{activeProfile?.displayName ?? activePlayer.name}</div>
              {activeRelation === "friend" && <span className="bb-saved">フレンド</span>}
            </div>
            <Action kind="icon" onClick={closePopover} aria-label="参加者情報を閉じる">
              <X size={18} />
            </Action>
          </div>
          {idToken && activeUid && activeUid !== firebaseUser?.uid && (
            <div className="mt-3 flex flex-col gap-2">
              {activeRelation === "none" && (
                <Action small onClick={() => void sendFriendRequest(activeUid)} disabled={requestingUid === activeUid}>
                  {requestingUid === activeUid ? "申請中…" : "フレンド申請"}
                </Action>
              )}
              {activeRelation === "outgoing" && <div className="bb-note">フレンド申請中です</div>}
              {activeRelation === "incoming" && (
                <>
                  <p className="bb-note">相手からフレンド申請が届いています</p>
                  <Action small onClick={() => void approveFriendRequest(activeUid)} disabled={approvingUid === activeUid}>
                    {approvingUid === activeUid ? "承認中…" : "承認"}
                  </Action>
                </>
              )}
              {requestError && <div className="bb-error" role="alert">{requestError}</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
