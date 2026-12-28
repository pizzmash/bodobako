import { useEffect, useRef } from "react";
import { useBlocker, useNavigate, useParams } from "react-router-dom";
import { useRoom } from "../context/RoomContext";
import { Z } from "../styles/tokens";
import { ParticipantProfilesContext, useParticipantProfiles } from "./AppHeader/hooks/useParticipantProfiles";
import { GameView } from "./GameView";
import { Room } from "./Room";
import { Action } from "./ui/Action";
import { Modal } from "./ui/Modal";
import { Spinner } from "./ui/Spinner";

/**
 * /room/:code に対応するオーバーレイコンポーネント。
 * Lobby は Layout 側で常時マウントされているため、ここでは Room/GameView のみ返す。
 *
 * - playerName 未設定 → Lobby の名前入力からそのまま参加
 * - room.status === "waiting" → Room（待機室モーダル、Lobby を背景にオーバーレイ）
 * - room.status === "playing" | "finished" → GameView
 * - ブラウザ戻る/先に進む → skipBlockerRef が false なら確認ダイアログ
 */
export function RoomPage() {
  const { code } = useParams<{ code: string }>();
  const {
    playerName,
    room,
    resultPlayers,
    isCreatingRoom,
    connectToRoom,
    proceedLeave,
    errorMsg,
    clearError,
    forfeitNotification,
    clearForfeitNotification,
  } = useRoom();
  const profiles = useParticipantProfiles(resultPlayers ?? room?.players ?? null);
  // マウント時点で room が既にセットされていれば接続済みとみなす
  // （joinRoom 等で room がセットされた後に RoomPage がマウントされるケースに対応）
  const connectAttempted = useRef(room !== null);
  const navigate = useNavigate();

  // playerName が確定し、まだ接続していなければ接続を試みる（1回のみ）
  useEffect(() => {
    if (!code || !playerName || room || connectAttempted.current) return;
    connectAttempted.current = true;
    connectToRoom(code, playerName);
  }, [code, playerName, room, connectToRoom]);

  // ブラウザの「戻る/進む」（POP ナビゲーション）のみブロックして確認ダイアログを挟む。
  // leaveRoom() や navigate() による PUSH/REPLACE は素通りさせる。
  const blocker = useBlocker(
    ({ historyAction }) =>
      historyAction === "POP" && (!!room || isCreatingRoom),
  );

  useEffect(() => {
    if (!forfeitNotification) return;
    const timer = setTimeout(() => clearForfeitNotification(), 5000);
    return () => clearTimeout(timer);
  }, [forfeitNotification, clearForfeitNotification]);

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    const warning = room?.status === "playing" && room.gameId === "hyper-robot"
      ? "退出すると全員の対戦が終了します。今回だけ見送るときは宣言前のパスか、解答中のギブアップを使えます。退出しますか？"
      : (room?.gameId === "coyote" || room?.gameId === "hellapagos") && room.status === "playing"
        ? "退出すると、観戦中でも対戦全体が終了します。退出しますか？"
        : "ルームを退出しますか？";
    const confirmed = window.confirm(warning);
    if (confirmed) {
      proceedLeave();
      blocker.proceed();
    } else {
      blocker.reset();
    }
  }, [blocker, proceedLeave, room?.gameId, room?.status]);

  if (!playerName) return null;

  const toast = forfeitNotification ? (
    <div
      className="fixed top-1 left-1/2 w-max max-w-[calc(100%-16px)] -translate-x-1/2 break-words bg-[#1d1d1f] text-center text-white text-[13px] leading-[18px] font-medium px-3 py-1.5 rounded-xl pointer-events-none animate-fade-in sm:top-3 sm:text-sm sm:px-5 sm:py-2"
      role="status"
      style={{ zIndex: Z.invite }}
    >
      {forfeitNotification}
    </div>
  ) : null;

  if (room) {
    return (
      <ParticipantProfilesContext.Provider value={profiles}>
        {room.status === "waiting" ? <Room /> : <>{toast}<GameView /></>}
      </ParticipantProfilesContext.Provider>
    );
  }

  if (errorMsg) {
    return (
      <Modal key="error" title="ルームに参加できませんでした">
        <h2 className="bb-title">
          <span className="inline-block">ルームに参加</span><span className="inline-block">できませんでした</span>
        </h2>
        <p role="alert" className="bb-error my-4">{errorMsg}</p>
        <Action
          onClick={() => {
            clearError();
            navigate("/");
          }}
          className="w-full"
        >
          ロビーに戻る
        </Action>
      </Modal>
    );
  }

  return (
    <Modal title="ルームに接続中">
      <div className="flex items-center justify-center gap-3"><Spinner size={22} />ルームに接続中…</div>
    </Modal>
  );
}
