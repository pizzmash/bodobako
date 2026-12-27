import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Action } from "../ui/Action";
import { Modal } from "../ui/Modal";
import { Avatar } from "../ui/Avatar";
import { useFriends } from "./hooks/useFriends";
import { useSendInvites } from "./hooks/useSendInvites";

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  idToken: string | null;
  roomCode: string;
}

export function InviteModal({ isOpen, onClose, idToken, roomCode }: InviteModalProps) {
  const [friendSearch, setFriendSearch] = useState("");
  const [selectedFriendUids, setSelectedFriendUids] = useState<string[]>([]);

  const { friends, isLoadingFriends, loadFriends } = useFriends(idToken);
  const { isSendingInvites, inviteError, inviteSuccess, sendInvites, resetStatus } =
    useSendInvites(idToken, roomCode);

  useEffect(() => {
    if (!isOpen) return;
    resetStatus();
    setFriendSearch("");
    setSelectedFriendUids([]);
    void loadFriends();
  }, [isOpen, loadFriends, resetStatus]);

  const filteredFriends = useMemo(() => {
    const query = friendSearch.trim().toLowerCase();
    if (!query) return friends;
    return friends.filter((f) => f.displayName.toLowerCase().includes(query));
  }, [friends, friendSearch]);

  const selectedFriendUidsSet = useMemo(() => new Set(selectedFriendUids), [selectedFriendUids]);

  const toggleFriend = (uid: string) => {
    setSelectedFriendUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const selectAllFiltered = () => {
    setSelectedFriendUids((prev) => {
      const merged = new Set(prev);
      for (const f of filteredFriends) merged.add(f.uid);
      return Array.from(merged);
    });
  };

  const handleSendInvites = () => {
    void sendInvites(selectedFriendUids, () => {
      setSelectedFriendUids([]);
      setFriendSearch("");
    });
  };

  if (!isOpen) return null;

  return (
    <Modal title="フレンドを招待" onClose={onClose} className="bb-invite">
      <div className="bb-modal-head">
        <h2>フレンドを招待</h2>
        <Action kind="icon" aria-label="閉じる" onClick={onClose}><X size={18} /></Action>
      </div>
      <label className="bb-search">
        <Search size={18} aria-hidden />
        <input
          className="bb-input"
          placeholder="フレンド名で検索"
          aria-label="フレンド名で検索"
          value={friendSearch}
          onChange={(e) => setFriendSearch(e.target.value)}
          type="search"
        />
      </label>
      <div className="my-2 flex flex-wrap gap-x-5">
        <Action kind="text" small onClick={selectAllFiltered} disabled={!filteredFriends.length}>
          表示中を全選択
        </Action>
        <Action kind="text" small onClick={() => setSelectedFriendUids([])} disabled={!selectedFriendUids.length}>
          選択解除
        </Action>
      </div>
      <div className="bb-invite-list overflow-y-auto overscroll-contain">
        {isLoadingFriends ? (
          <p className="bb-note py-6 text-center">フレンドを読み込み中です…</p>
        ) : filteredFriends.length === 0 ? (
          <p className="bb-note py-6 text-center">
            {friendSearch ? "一致するフレンドがいません" : "招待できるフレンドがいません"}
          </p>
        ) : (
          filteredFriends.map((friend) => (
            <label key={friend.uid} className="bb-divider flex min-h-14 cursor-pointer items-center gap-3 py-2 pr-2">
              <Avatar variant="account" photoURL={friend.photoURL} displayName={friend.displayName} size={36} />
              <span className="min-w-0 flex-1 text-sm font-medium">{friend.displayName}</span>
              <input
                type="checkbox"
                checked={selectedFriendUidsSet.has(friend.uid)}
                onChange={() => toggleFriend(friend.uid)}
                className="size-5 shrink-0 accent-[var(--accent)]"
                aria-label={friend.displayName}
              />
            </label>
          ))
        )}
      </div>
      {inviteError && <p className="bb-error mt-3" role="alert">{inviteError}</p>}
      {inviteSuccess && <p className="bb-saved mt-3" role="status">{inviteSuccess}</p>}
      <div className="bb-divider flex flex-wrap items-center justify-between gap-3 pt-4">
        <p className="bb-note" aria-live="polite">{selectedFriendUids.length}人選択中</p>
        <Action
          onClick={handleSendInvites}
          disabled={!selectedFriendUids.length || isSendingInvites}
        >
          {isSendingInvites ? "送信中…" : "招待を送信"}
        </Action>
      </div>
    </Modal>
  );
}
