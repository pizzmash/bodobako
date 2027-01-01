import { getAllGames, getGameDefinition } from "@bodobako/shared";
import { Bot, Minus, Plus, UserPlus } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useRoom } from "../context/RoomContext";
import { useGameProfiles } from "./AppHeader/hooks/useParticipantProfiles";
import { PlayerCard } from "./GameSidebar/PlayerCard";
import { GameArt } from "./Lobby/GameArt";
import { InviteModal } from "./Room/InviteModal";
import { Action } from "./ui/Action";
import { CopyButton } from "./ui/CopyButton";
import { Modal } from "./ui/Modal";
import { Spinner } from "./ui/Spinner";

export function Room() {
  const { room, playerId, startGame, leaveRoom, isCreatingRoom, creatingGameId, setCpuCount, errorMsg } = useRoom();
  const { idToken, cardStyle } = useAuth();
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const { profilesByUid, photoURLs } = useGameProfiles(room?.players ?? null, playerId);

  if (isCreatingRoom && !room) {
    const pendingGame = getAllGames().find((g) => g.id === creatingGameId);
    return (
      <Modal title="ルームを作成中">
        <h2 className="bb-title">{pendingGame?.name ?? "ゲーム"}</h2>
        <div className="bb-note mt-4 flex items-center gap-3">
          <Spinner size={22} />ルームを作成中…
        </div>
      </Modal>
    );
  }

  if (!room) return null;
  const game = getGameDefinition(room.gameId) ?? {
    id: room.gameId, name: room.gameId, minPlayers: 2, maxPlayers: null,
  };
  const isHost = playerId === room.hostId;
  const needed = game.minPlayers - room.players.length;
  const cpuCount = room.players.filter((player) => player.kind === "cpu").length;

  return (
    <Modal title={`${game.name}の待機室`} className="bb-waiting">
      <div>
        <div className="flex items-center gap-4">
          <div className="bb-room-art shrink-0">
            <GameArt gameId={game.id} />
          </div>
          <div>
            <h2 className="bb-title">{game.name}</h2>
            <p className="bb-note">待機室</p>
          </div>
        </div>

        <div className="bb-divider bb-room-code">
          <h3 className="bb-label">ルームコード</h3>
          <div className="bb-code-row">
            <strong className="bb-code select-all text-4xl">{room.code}</strong>
            <CopyButton text={room.code} label="ルームコードをコピー" />
          </div>
          <p className="bb-note mt-2">このコードを友だちに伝えましょう。</p>
        </div>
      </div>

      <div className="bb-divider bb-roster">
        <h3 className="bb-label">
          プレイヤー <span className="bb-muted ml-1 font-normal">{room.players.length}
            {game.maxPlayers != null && ` / ${game.maxPlayers}`}人</span>
        </h3>
        <ul className="overflow-y-auto" aria-label="参加者一覧">
          {room.players.map((p, i) => {
            const profile = p.userId ? profilesByUid[p.userId] : null;
            const style = p.id === playerId ? cardStyle : profile?.cardStyle;
            return (
              <li key={p.id}>
                <PlayerCard
                  compact
                  playerId={p.id}
                  playerName={p.name}
                  isCpu={p.kind === "cpu"}
                  isHost={p.id === room.hostId}
                  colorIndex={i}
                  isMe={p.id === playerId}
                  isCurrentPlayer={null}
                  photoURL={photoURLs[p.id]}
                  accentColor={style?.accentColor}
                  bgPattern={style?.bgPattern}
                />
              </li>
            );
          })}
        </ul>
        {isHost && room.maxCpuSeats !== undefined && (
          <div className="bb-cpu-controls mt-2" role="group" aria-label="CPUの人数">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                <Bot size={18} aria-hidden />CPU
                <span className="bb-muted font-normal tabular-nums" aria-live="polite" aria-atomic="true">
                  {room.maxCpuSeats === 0 ? "満員" : `${cpuCount} / ${room.maxCpuSeats}人`}
                </span>
              </span>
              <div className="ml-auto flex gap-1">
                <Action kind="icon" small title="CPUを外す" aria-label="CPUを外す"
                  disabled={cpuCount === 0} onClick={() => setCpuCount(cpuCount - 1)}>
                  <Minus size={20} aria-hidden />
                </Action>
                <Action kind="icon" small title="CPUを追加" aria-label="CPUを追加"
                  disabled={cpuCount >= room.maxCpuSeats} onClick={() => setCpuCount(cpuCount + 1)}>
                  <Plus size={20} aria-hidden />
                </Action>
              </div>
            </div>
            {errorMsg && <p className="bb-error text-sm" role="alert">{errorMsg}</p>}
          </div>
        )}
        {(needed > 0 || !isHost) && (
          <p role="status" className="bb-note mt-3">
            {needed > 0
              ? `あと${needed}人でゲームを開始できます。`
              : "ホストがゲームを開始するのを待っています。"}
          </p>
        )}
      </div>

      <div className="bb-room-controls">
        {isHost && (
          <div className="flex grow flex-wrap gap-2">
            {idToken && (
              <Action kind="soft" className="grow" onClick={() => setIsInviteModalOpen(true)}>
                <UserPlus size={16} aria-hidden />フレンドを招待
              </Action>
            )}
            <Action className="grow" onClick={startGame} disabled={needed > 0}>ゲーム開始</Action>
          </div>
        )}
        <Action kind="danger" small onClick={leaveRoom}>退出する</Action>
      </div>

      {isInviteModalOpen && isHost && idToken && (
        <InviteModal
          isOpen
          onClose={() => setIsInviteModalOpen(false)}
          idToken={idToken}
          roomCode={room.code}
        />
      )}
    </Modal>
  );
}
