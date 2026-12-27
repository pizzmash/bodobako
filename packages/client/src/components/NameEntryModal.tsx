import { ArrowRight, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useRoom } from "../context/RoomContext";
import { MAX_PLAYER_NAME_LENGTH } from "../lib/constants";
import { GameArt } from "./Lobby/GameArt";
import { Action } from "./ui/Action";
import { GoogleSignIn } from "./ui/GoogleSignIn";
import { Modal } from "./ui/Modal";
import { Spinner } from "./ui/Spinner";

interface NameEntryProps {
  onStart?: (name: string) => void;
  label?: string;
}

export function NameEntry({ onStart, label }: NameEntryProps) {
  const { setPlayerName } = useRoom();
  const { isAuthLoading, isProfileLoading } = useAuth();
  const [draft, setDraft] = useState("");

  if (isAuthLoading || isProfileLoading) {
    return <div className="flex min-h-11 items-center gap-2 bb-note"><Spinner size={20} />読み込み中…</div>;
  }

  return (
    <form
      className="bb-entry"
      onSubmit={(e) => {
        e.preventDefault();
        const name = draft.trim();
        if (!name) return;
        setPlayerName(name);
        onStart?.(name);
      }}
    >
      <input
        className="bb-input"
        placeholder="プレイヤー名"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={MAX_PLAYER_NAME_LENGTH}
        aria-label="プレイヤー名入力"
        autoComplete="nickname"
        enterKeyHint="done"
        type="text"
      />
      <Action type="submit" disabled={!draft.trim()} aria-label={label ?? "ゲームを始める"}>
        {label ?? "はじめる"}<ArrowRight size={16} aria-hidden />
      </Action>
    </form>
  );
}

/** 初回に名前より先に一覧からゲームを選んだ場合も、そのまま作成できる。 */
export function NameEntryModal({ game, onClose }: {
  game: { id: string; name: string };
  onClose: () => void;
}) {
  const { createRoom } = useRoom();
  const { firebaseUser } = useAuth();

  return (
    <Modal title={`${game.name}のルームを作成`} onClose={onClose}>
      <div className="bb-modal-head">
        <h2>{game.name}</h2>
        <Action kind="icon" aria-label="閉じる" onClick={onClose}><X size={18} /></Action>
      </div>
      <GameArt gameId={game.id} />
      <p className="bb-note mb-3 mt-5">ゲームで使う名前を決めてください。</p>
      <NameEntry
        label="ルームを作成"
        onStart={(name) => {
          onClose();
          createRoom(name, game.id);
        }}
      />
      {!firebaseUser && <div className="mt-3"><GoogleSignIn /></div>}
    </Modal>
  );
}
