import type { Player } from "@bodobako/shared";
import { useAuth } from "../context/AuthContext";
import { useGameTabs } from "../hooks/useCompactGame";
import { GameDialog } from "./ui/GameDialog";
import { useParticipantProfiles } from "./AppHeader/hooks/useParticipantProfiles";
import { PlayerCard } from "./GameSidebar/PlayerCard";

interface RematchConfirmModalProps {
  rematchRequests: string[];
  allPlayers: Player[];
  playerId: string | null;
  /** ゲームの最小プレイ人数（GameDefinition.minPlayers） */
  minPlayers: number;
  onConfirm: () => void;
  onClose: () => void;
}

export function RematchConfirmModal({
  rematchRequests,
  allPlayers,
  playerId,
  minPlayers,
  onConfirm,
  onClose,
}: RematchConfirmModalProps) {
  const { firebaseUser, profilePhotoURL, cardStyle: myCardStyle } = useAuth();
  const [profilesByUid] = useParticipantProfiles(allPlayers);
  const compact = !!useGameTabs();
  const canStart = rematchRequests.length >= minPlayers;

  return (
    <GameDialog title={`再戦希望者 (${rematchRequests.length}人)`} onClose={onClose}>
      <div className="flex flex-col gap-2 mb-5 max-h-[220px] overflow-y-auto text-left [&>*]:shrink-0">
        {rematchRequests.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-2">希望者を待っています...</p>
        ) : (
          rematchRequests.map((pid) => {
            const isMe = pid === playerId;
            const player = allPlayers.find((p) => p.id === pid);
            const colorIndex = allPlayers.findIndex((p) => p.id === pid);
            const uid = player?.userId;
            const profile = uid ? profilesByUid[uid] : null;
            const playerCardStyle = isMe ? myCardStyle : (profile?.cardStyle ?? null);
            const photoURL = isMe
              ? (profilePhotoURL ?? firebaseUser?.photoURL ?? profile?.photoURL ?? undefined)
              : (profile?.photoURL || undefined);
            return (
              <PlayerCard
                key={pid}
                compact={compact}
                playerId={pid}
                playerName={player?.name ?? "不明"}
                colorIndex={colorIndex >= 0 ? colorIndex : 0}
                accentColor={playerCardStyle?.accentColor}
                bgPattern={playerCardStyle?.bgPattern}
                isMe={isMe}
                isCurrentPlayer={null}
                photoURL={photoURL}
                avatarDisplayName={profile?.displayName ?? player?.name ?? undefined}
              />
            );
          })
        )}
      </div>

      <div className="flex shrink-0 gap-2">
        <button
          onClick={onConfirm}
          disabled={!canStart}
          className="flex-1 min-h-[44px] rounded-2xl border-0 text-sm font-bold text-white cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed bg-green-gradient shadow-action-green"
        >
          このメンバーで再戦
        </button>
        <button
          onClick={onClose}
          className="w-20 min-h-[44px] rounded-2xl border-2 border-gray-200 bg-white text-sm font-bold text-gray-700 cursor-pointer hover:bg-gray-50 transition-colors"
        >
          閉じる
        </button>
      </div>
    </GameDialog>
  );
}
