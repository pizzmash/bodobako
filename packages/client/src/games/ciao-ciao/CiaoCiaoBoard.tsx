import { ArrowRight, Hourglass } from "lucide-react";
import { useCallback, useState } from "react";
import { GameResultOverlay } from "../../components/GameResultOverlay";
import { useRoom } from "../../context/RoomContext";
import { useCompactGame } from "../../hooks/useCompactGame";
import { useResolvedPlayerColors } from "../../hooks/useResolvedPlayerColors";
import "./styles.css";
import "./desktop.css";
import { Bridge } from "./Bridge";
import { BridgeStandings } from "./BridgeStandings";
import jungleImage from "./jungle.png";
import { ChallengePanel } from "./ChallengePanel";
import { DeclarePanel } from "./DeclarePanel";
import { DiceArea } from "./DiceArea";
import { Meeple } from "./Meeple";
import { RevealOverlay } from "./RevealOverlay";
import { CC, CIAO_PLAYER_COLORS, FONT_BODY } from "./constants";

function stepName(step: number) {
  if (step === 0) return "スタート";
  if (step >= 10) return "ゴール";
  return `${step}マス目`;
}

export function CiaoCiaoBoard({ photoURLs }: { photoURLs: Record<string, string | undefined> }) {
  const { gameState, playerId, sendMove, room, gameResult, resultPlayers } = useRoom();
  const compact = useCompactGame(744); // 1024pxからサイドバーの隣に吊り橋を表示
  const [bridgeAnimating, setBridgeAnimating] = useState(false);
  const state = gameState?.gameId === "ciao-ciao" ? gameState.state : null;
  const players = resultPlayers ?? room?.players ?? null;

  const getName = useCallback(
    (pid: string) => players?.find((p) => p.id === pid)?.name ?? pid.slice(0, 8),
    [players],
  );
  const resolveColor = useResolvedPlayerColors(players);
  const getMeepleColor = useCallback(
    (pid: string) => {
      const idx = state?.playerIds.indexOf(pid) ?? 0;
      return resolveColor(pid, CIAO_PLAYER_COLORS[idx]?.meeple ?? "#888");
    },
    [resolveColor, state?.playerIds],
  );

  if (!state || !playerId || !room) return null;

  const currentPid = state.playerIds[state.currentPlayerIndex];
  const challengerPid = state.currentChallengerIndex === null
    ? null
    : state.playerIds[state.currentChallengerIndex];
  const playing = !state.finished && !gameResult;
  const isMyTurn = currentPid === playerId && playing;
  const isMyChallenge = challengerPid === playerId && playing;
  const position = state.bridgePositions[currentPid] ?? 0;
  const destination = playing && state.declaredValue !== null ? position + state.declaredValue : null;
  const showResult = !!gameResult && !bridgeAnimating;

  let actionArea = null;
  if (state.phase === "rolling" && isMyTurn) {
    actionArea = <DiceArea compact={compact} onRoll={() => sendMove({ type: "roll" })} />;
  } else if (state.phase === "declaring" && isMyTurn && state.diceRoll !== null) {
    actionArea = (
      <DeclarePanel
        compact={compact}
        myRoll={state.diceRoll}
        onDeclare={(value) => sendMove({ type: "declare", value })}
      />
    );
  } else if (state.phase === "challenging" && isMyChallenge && state.declaredValue !== null) {
    actionArea = (
      <ChallengePanel
        compact={compact}
        declarerName={getName(currentPid)}
        declarerColor={resolveColor(currentPid, CIAO_PLAYER_COLORS[state.currentPlayerIndex]?.fill ?? "#888")}
        declaredValue={state.declaredValue}
        onTrust={() => sendMove({ type: "challenge", action: "trust" })}
        onCallLiar={() => sendMove({ type: "challenge", action: "call-liar" })}
      />
    );
  } else if (state.phase !== "revealing" && playing) {
    const targetPid = challengerPid ?? currentPid;
    const phaseLabels = {
      rolling: "サイコロを振っています",
      declaring: "数字を選んでいます",
      challenging: "判断しています",
    };
    actionArea = (
      <div className="ciao-waiting text-center text-sm" role="status">
        {compact && state.phase === "challenging" && (
          <p className="flex justify-center font-bold">
            <span className="truncate">{getName(currentPid)}</span>
            <span className="shrink-0">の宣言「{state.declaredValue}」</span>
          </p>
        )}
        {!compact && <Hourglass size={26} aria-hidden />}
        {(compact || challengerPid) && (
          <p className="flex justify-center font-semibold">
            <span className="truncate">{getName(targetPid)}</span>
            <span className="shrink-0">{compact ? "のターン" : "が判断しています"}</span>
          </p>
        )}
        {(compact || !challengerPid) && (
          <p className="room-loading-dots" style={compact ? { color: CC.outline } : undefined}>
            {phaseLabels[state.phase]}
          </p>
        )}
      </div>
    );
  }

  const standings = (
    <BridgeStandings
      state={state}
      playerId={playerId}
      getName={getName}
      photoURLs={photoURLs}
      getMeepleColor={getMeepleColor}
      final={showResult}
    />
  );

  return (
    <main className={compact ? "ciao-compact" : "ciao-desktop"} style={{ fontFamily: FONT_BODY }}>
      <div className="ciao-jungle absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <img src={jungleImage} alt="" className="w-full h-full object-cover" />
      </div>
      <div className={compact ? "ciao-table" : "ciao-stage"} inert={showResult}>
        {compact && !showResult && standings}
        {!compact && playing && (
          <div className="ciao-sign" role="status">
            <p className="ciao-sign-title">
              <Meeple color={getMeepleColor(currentPid)} wooden />
              <span className="truncate" title={getName(currentPid)}>
                {isMyTurn ? "あなた" : getName(currentPid)}
              </span>
              <span className="shrink-0">
                {destination === null ? "のターン" : `の宣言「${state.declaredValue}」`}
              </span>
            </p>
            <p className="ciao-distance">
              {destination === null ? (
                <>ゴールまで あと <strong>{10 - position}</strong> マス</>
              ) : (
                <>
                  {stepName(position)}
                  <ArrowRight size={20} aria-label="から" />
                  {stepName(destination)}
                </>
              )}
            </p>
          </div>
        )}
        <Bridge
          compact={compact}
          state={state}
          highlightedTile={destination}
          getName={getName}
          photoURLs={photoURLs}
          getMeepleColor={getMeepleColor}
          onAnimatingChange={setBridgeAnimating}
        />
        {!showResult && <div className={compact ? "ciao-actions" : "ciao-controls"}>{actionArea}</div>}
      </div>
      {state.phase === "revealing" && state.challengeResult && playing && (
        <RevealOverlay
          compact={compact}
          result={state.challengeResult}
          declarerName={getName(currentPid)}
          challengerName={getName(state.challengeResult.challengerId)}
          isMyTurn={isMyTurn}
          onAck={() => sendMove({ type: "ack-reveal" })}
        />
      )}
      {showResult && <GameResultOverlay>{state.finished && standings}</GameResultOverlay>}
    </main>
  );
}
