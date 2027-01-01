import type { Player } from "@bodobako/shared";
import { useAuth } from "../context/AuthContext";
import { useGameProfiles } from "./AppHeader/hooks/useParticipantProfiles";
import { Action } from "./ui/Action";
import { Modal } from "./ui/Modal";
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
  const { cardStyle: myCardStyle } = useAuth();
  const { profilesByUid, photoURLs } = useGameProfiles(allPlayers, playerId);
  const title = `再戦希望者 (${rematchRequests.length}人)`;

  return (
    <Modal title={title} className="bb-rematch-dialog" onClose={onClose}>
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {rematchRequests.length === 0 ? (
        <p className="bb-note mb-4 py-2">希望者を待っています...</p>
      ) : (
        <ul className="bb-rematch mb-4 max-h-[min(40dvh,260px)] overflow-y-auto" aria-label="再戦希望者">
          {rematchRequests.map((pid) => {
            const isMe = pid === playerId;
            const colorIndex = allPlayers.findIndex((p) => p.id === pid);
            const player = allPlayers[colorIndex];
            const uid = player?.userId;
            const profile = uid ? profilesByUid[uid] : null;
            const playerCardStyle = isMe ? myCardStyle : (profile?.cardStyle ?? null);
            return (
              <li key={pid}>
                <PlayerCard
                  compact
                  playerId={pid}
                  playerName={player?.name ?? "不明"}
                  isCpu={player?.kind === "cpu"}
                  colorIndex={Math.max(0, colorIndex)}
                  accentColor={playerCardStyle?.accentColor}
                  bgPattern={playerCardStyle?.bgPattern}
                  isMe={isMe}
                  isCurrentPlayer={null}
                  photoURL={photoURLs[pid]}
                  avatarDisplayName={profile?.displayName}
                />
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <Action small onClick={onConfirm} disabled={rematchRequests.length < minPlayers} className="grow">
          このメンバーで再戦
        </Action>
        <Action small kind="soft" onClick={onClose}>閉じる</Action>
      </div>
    </Modal>
  );
}
