import type { CiaoCiaoStateView } from "@bodobako/shared";
import { useCallback, useMemo, useState } from "react";
import { useParticipantProfiles } from "../../components/AppHeader/hooks/useParticipantProfiles";
import { GameResultOverlay } from "../../components/GameResultOverlay";
import { useAuth } from "../../context/AuthContext";
import { useRoom } from "../../context/RoomContext";
import { useCompactGame } from "../../hooks/useCompactGame";
import { useResolvedPlayerColors } from "../../hooks/useResolvedPlayerColors";
import "./styles.css";
import { Bridge } from "./Bridge";
import { BridgeStandings } from "./BridgeStandings";
import jungleImage from "./jungle.png";
import { ChallengePanel } from "./ChallengePanel";
import { DeclarePanel } from "./DeclarePanel";
import { DiceArea } from "./DiceArea";
import { RevealOverlay } from "./RevealOverlay";
import { CC, CIAO_PLAYER_COLORS, FONT_BODY } from "./constants";

export function CiaoCiaoBoard() {
  const {
    gameState,
    playerId,
    sendMove,
    room,
    gameResult,
  } = useRoom();
  const { firebaseUser } = useAuth();
  const compact = useCompactGame(1000);
  const [profilesByUid] = useParticipantProfiles(room?.players ?? null);
  const [bridgeAnimating, setBridgeAnimating] = useState(false);

  const state = gameState?.gameId === "ciao-ciao"
    ? (gameState.state as CiaoCiaoStateView)
    : null;

  const getName = useCallback(
    (pid: string) => room?.players.find((p) => p.id === pid)?.name ?? pid.slice(0, 8),
    [room?.players],
  );

  const getPhotoURL = useCallback(
    (pid: string) => {
      const player = room?.players.find((p) => p.id === pid);
      const uid = player?.userId;
      if (!uid) return undefined;
      if (pid === playerId) return firebaseUser?.photoURL ?? profilesByUid[uid]?.photoURL ?? undefined;
      return profilesByUid[uid]?.photoURL ?? undefined;
    },
    [room?.players, playerId, firebaseUser?.photoURL, profilesByUid],
  );

  const resolveColor = useResolvedPlayerColors(room?.players ?? null);

  const getColor = useCallback(
    (pid: string) => {
      const idx = state?.playerIds.indexOf(pid) ?? 0;
      return resolveColor(pid, CIAO_PLAYER_COLORS[idx]?.fill ?? "#888");
    },
    [resolveColor, state?.playerIds],
  );

  const getMeepleColor = useCallback(
    (pid: string) => {
      const idx = state?.playerIds.indexOf(pid) ?? 0;
      return resolveColor(pid, CIAO_PLAYER_COLORS[idx]?.meeple ?? "#888");
    },
    [resolveColor, state?.playerIds],
  );

  // 手番プレイヤーのID
  const currentPid = state ? state.playerIds[state.currentPlayerIndex] : null;
  const isMyTurn = currentPid === playerId && !state?.finished && !gameResult;

  // チャレンジ中のプレイヤーID
  const challengerPid = state?.currentChallengerIndex !== null && state?.currentChallengerIndex !== undefined
    ? state.playerIds[state.currentChallengerIndex]
    : null;
  const isMyChallenge = challengerPid === playerId && !state?.finished && !gameResult;

  // 宣言中のハイライト：手番プレイヤーの位置 + 宣言値
  const highlightedTile = useMemo(() => {
    if (!state || !state.declaredValue) return null;
    if (state.phase !== "challenging" && state.phase !== "revealing") return null;
    const pos = state.bridgePositions[state.playerIds[state.currentPlayerIndex]] ?? 0;
    return pos + state.declaredValue;
  }, [state]);

  if (gameState !== null && gameState.gameId !== "ciao-ciao") return null;
  if (!state || !playerId || !room) return null;

  // ---- アクションエリア ----
  let actionArea = null;
  if (state.phase === "rolling" && isMyTurn) {
    actionArea = <DiceArea onRoll={() => sendMove({ type: "roll" })} />;
  } else if (state.phase === "declaring" && isMyTurn && state.diceRoll !== null) {
    actionArea = (
      <DeclarePanel
        myRoll={state.diceRoll}
        onDeclare={(value) => sendMove({ type: "declare", value })}
      />
    );
  } else if (state.phase === "challenging" && isMyChallenge && state.declaredValue !== null) {
    actionArea = (
      <ChallengePanel
        declarerName={getName(currentPid!)}
        declarerColor={getColor(currentPid!)}
        declaredValue={state.declaredValue}
        onTrust={() => sendMove({ type: "challenge", action: "trust" })}
        onCallLiar={() => sendMove({ type: "challenge", action: "call-liar" })}
      />
    );
  } else if (state.phase !== "revealing" && !state.finished && !gameResult) {
    // 待機メッセージ
    const targetPid = state.phase === "challenging" && challengerPid
      ? challengerPid
      : currentPid;
    const phaseLabels: Record<string, string> = {
      rolling: "サイコロを振っています",
      declaring: "数字を選んでいます",
      challenging: "判断しています",
    };
    actionArea = (
      <div className="ciao-waiting text-center text-sm" style={{ fontFamily: FONT_BODY }} role="status">
        {compact && state.phase === "challenging" && (
          <p className="flex justify-center font-bold">
            <span className="truncate">{getName(currentPid!)}</span>
            <span className="shrink-0">の宣言「{state.declaredValue}」</span>
          </p>
        )}
        <p
          className="flex justify-center font-semibold"
          style={compact ? undefined : {
            color: "#fff",
            textShadow: "0 1px 4px rgba(0,0,0,0.7), 0 0 8px rgba(0,0,0,0.5)",
          }}
        >
          <span className="truncate">{targetPid ? getName(targetPid) : ""}</span>
          <span className="shrink-0">のターン</span>
        </p>
        <p className="room-loading-dots" style={{ color: CC.outline }}>
          {phaseLabels[state.phase] ?? ""}
        </p>
      </div>
    );
  }

  // ---- Reveal オーバーレイ ----
  let revealOverlay = null;
  if (state.phase === "revealing" && state.challengeResult && !state.finished && !gameResult) {
    revealOverlay = (
      <RevealOverlay
        result={state.challengeResult}
        declarerName={getName(currentPid!)}
        challengerName={getName(state.challengeResult.challengerId)}
        isMyTurn={isMyTurn}
        onAck={() => sendMove({ type: "ack-reveal" })}
      />
    );
  }

  const bridge = (
    <Bridge
      compact={compact}
      state={state}
      highlightedTile={highlightedTile}
      getName={getName}
      getPhotoURL={getPhotoURL}
      getMeepleColor={getMeepleColor}
      onAnimatingChange={setBridgeAnimating}
    />
  );

  const jungle = (
    <div className="ciao-jungle absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
      <img
        src={jungleImage}
        alt=""
        className="w-full h-full object-cover"
      />
    </div>
  );

  if (compact) {
    const showResult = !!gameResult && !bridgeAnimating;
    const standings = (
      <BridgeStandings
        state={state}
        playerId={playerId}
        getName={getName}
        getMeepleColor={getMeepleColor}
        final={showResult}
      />
    );
    return (
      <main className="ciao-compact" style={{ fontFamily: FONT_BODY }}>
        {jungle}
        <div className="ciao-table" inert={showResult}>
          {!showResult && standings}
          {bridge}
          {!showResult && <div className="ciao-actions">{actionArea}</div>}
        </div>
        {revealOverlay}
        {showResult && <GameResultOverlay>{state.finished && standings}</GameResultOverlay>}
      </main>
    );
  }

  return (
    <div
      ref={(el) => {
        // ボードの高さを「ビューポートの残り全体」に正確に合わせる
        if (el) {
          const top = el.getBoundingClientRect().top;
          el.style.height = `calc(100dvh - ${top}px)`;
        }
      }}
      className="relative overflow-hidden"
      style={{
        fontFamily: FONT_BODY,
      }}
    >
      {jungle}

      {/* メインコンテンツ */}
      <div className="relative h-full">
        {/* 橋エリア: 3D perspective で傾けて中央に配置 */}
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ perspective: "1000px" }}
        >
          <div style={{ transform: "rotateX(20deg) rotateY(-5deg)" }}>
            {bridge}
          </div>
        </div>

        {/* アクションエリア: 画面下部に配置（コンテンツに応じた高さ） */}
        <div
          className="absolute inset-x-0 bottom-0 flex justify-center px-4 pb-4"
        >
          {actionArea}
        </div>
      </div>

      {/* Reveal オーバーレイ */}
      {revealOverlay}

      {/* ゲーム結果 */}
      {gameResult && !bridgeAnimating && <GameResultOverlay />}
    </div>
  );
}
