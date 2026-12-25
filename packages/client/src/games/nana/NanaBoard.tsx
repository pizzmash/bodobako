import type { NanaMove, NanaStateView, RoomInfo } from "@bodobako/shared";
import { MousePointer } from "lucide-react";
import { memo, useCallback, useMemo, useRef, type CSSProperties } from "react";
import { GameResultOverlay } from "../../components/GameResultOverlay";
import { useRoom } from "../../context/RoomContext";
import { useCompactGame } from "../../hooks/useCompactGame";
import { useResolvedPlayerColors } from "../../hooks/useResolvedPlayerColors";
import { withAlpha } from "../../lib/color";
import { CollectedSets, CompactTable } from "./CompactTable";
import {
    APP_HEADER_HEIGHT,
    C,
    FONT,
    NANA_HAND_FOOTER_HEIGHT_DESKTOP,
    PLAYER_COLORS,
} from "./constants";
import { FieldCardView, findVisibleCardNumber } from "./FieldCardView";
import { Sets, unturnedCards } from "./OpponentArea";
import { RulesPanel } from "./RulesPanel";
import { StatusPanel } from "./StatusPanel";
import { TurnFlipsBar } from "./TurnFlipsBar";

// ── サブコンポーネント ────────────────────────────────────────────────────────────────────

const TurnFlipsSection = memo(function TurnFlipsSection({
  flips,
  state,
  resolvedNumbers,
  getPlayerColor,
}: {
  flips: NanaStateView["turnFlips"];
  state: NanaStateView;
  resolvedNumbers: Record<number, number | null>;
  getPlayerColor: (pid: string) => string;
}) {
  return (
    <div className="nana-history">
      <div className="nana-history-title" style={{ opacity: flips.length > 0 ? 1 : 0.65 }}>
        今ターンのカード
      </div>
      <TurnFlipsBar
        flips={flips}
        state={state}
        resolvedNumbers={resolvedNumbers}
        getPlayerColor={getPlayerColor}
      />
    </div>
  );
});

const GuideBanner = memo(function GuideBanner({
  isMyTurn,
  pendingResult,
  turnFlipsCount,
  compact,
}: {
  isMyTurn: boolean;
  pendingResult: "success" | "failure" | null;
  turnFlipsCount: number;
  compact: boolean;
}) {
  if (!isMyTurn || pendingResult !== null || turnFlipsCount >= 3) return null;
  const msgs = [
    compact ? "場札か手札の両端（MIN・MAX）を選択" : "場か誰かの手札からカードを1枚選んでください",
    "もう1枚めくってください！",
    "あと1枚！3枚揃えてセット！",
  ];
  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <div
        className="nana-guide-banner"
        style={{
          background: C.primary,
          color: "white",
          fontWeight: 700,
          padding: "10px var(--nana-banner-px, 24px)",
          borderRadius: 99,
          boxShadow: "0 4px 20px rgba(244,157,37,0.4)",
          fontSize: "var(--nana-banner-font, 13px)",
          fontFamily: FONT,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <MousePointer size={16} />
        {msgs[turnFlipsCount]}
      </div>
    </div>
  );
});

const ConfirmBanner = memo(function ConfirmBanner({
  isMyTurn,
  pendingResult,
  onConfirm,
}: {
  isMyTurn: boolean;
  pendingResult: "success" | "failure" | null;
  onConfirm: () => void;
}) {
  if (!isMyTurn || pendingResult === null) return null;
  const isSuccess = pendingResult === "success";
  const label = isSuccess ? "確認してセット獲得" : "確認してターン終了";
  const bg = isSuccess ? "#16a34a" : "#2563eb";
  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <button
        className="nana-confirm"
        onClick={onConfirm}
        style={{
          border: "none",
          background: bg,
          color: "white",
          fontWeight: 800,
          padding: "var(--nana-confirm-padding, 10px 20px)",
          borderRadius: 999,
          boxShadow: `0 6px 16px ${withAlpha(bg, 0.35)}`,
          fontSize: "var(--nana-banner-font, 13px)",
          fontFamily: FONT,
          cursor: "pointer",
        }}
      >
        {label}
      </button>
    </div>
  );
});

const FieldGrid = memo(function FieldGrid({
  compact = false,
  cardW,
  cardH,
  fieldCards,
  isMyTurn,
  pendingResult,
  displayTurnFlipIds,
  displayTurnFlipNumbers,
  onFlipField,
}: {
  compact?: boolean;
  cardW: number;
  cardH: number;
  fieldCards: NanaStateView["fieldCards"];
  isMyTurn: boolean;
  pendingResult: "success" | "failure" | null;
  displayTurnFlipIds: Set<number>;
  displayTurnFlipNumbers: Record<number, number | null>;
  onFlipField: (index: number) => void;
}) {
  const cols = fieldCards.length <= 6 ? 3 : fieldCards.length <= 8 ? 4 : 5;
  return (
    <div
      style={{
        display: "grid",
        "--nana-cols": cols,
        gridTemplateColumns: `repeat(${cols}, ${compact ? "var(--nana-card-width)" : `${cardW}px`})`,
        gap: compact ? 6 : 10,
        justifyContent: "center",
      } as CSSProperties}
    >
      {fieldCards.map((card, i) => {
        const clickable =
          isMyTurn && pendingResult === null && card !== null && !displayTurnFlipIds.has(card.id);
        const displayCard =
          card && displayTurnFlipIds.has(card.id)
            ? { ...card, number: displayTurnFlipNumbers[card.id] ?? card.number }
            : card;
        return (
          <FieldCardView
            key={card ? card.id : `empty-${i}`}
            index={i}
            card={displayCard}
            clickable={clickable}
            w={cardW}
            h={cardH}
            onClick={() => onFlipField(i)}
          />
        );
      })}
    </div>
  );
});

const HandFooter = memo(function HandFooter({
  state, playerId, myColor, isMyTurn, onFlipHand,
}: {
  state: NanaStateView;
  playerId: string;
  myColor: string;
  isMyTurn: boolean;
  onFlipHand: (targetPlayerId: string, position: "min" | "max") => void;
}) {
  const cards = state.hands[playerId] ?? [];
  const active = unturnedCards(state, playerId);
  return (
    <section
      className="nana-my-hand"
      aria-label="あなたの手札"
      style={{ "--nana-color": myColor, fontFamily: FONT } as CSSProperties}
    >
      <div className="nana-hand-title">
        あなたの手札
        <Sets numbers={state.collectedSets[playerId]} />
      </div>
      <div className="nana-hand-row" data-count={cards.length}>
        {!cards.length && <span className="text-sm text-slate-600">手札なし</span>}
        {cards.map(card => {
          const isFlipped = !active.includes(card);
          const edge = active[0] === card ? "min" : active.at(-1) === card ? "max" : null;
          const face = <span className="nana-face">{card.number}</span>;
          if (!edge) {
            return (
              <div key={card.id} className="nana-hand-card" data-flipped={isFlipped || undefined}>
                {face}
              </div>
            );
          }
          const canClick = isMyTurn && !state.pendingResult;
          return (
            <button
              key={card.id}
              className={`nana-hand-card${canClick ? " clickable" : ""}`}
              aria-label={`自分の${edge === "min" ? "最小" : "最大"} ${card.number} をめくる`}
              disabled={!canClick}
              onClick={() => onFlipHand(playerId, edge)}
            >
              {face}
              <span className="nana-tag">{edge.toUpperCase()}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
});

// ── メインコンポーネント ──────────────────────────────────────────────

export function NanaBoard() {
  const { gameState, playerId, room } = useRoom();
  if (gameState?.gameId !== "nana" || !playerId || !room) return null;
  return <NanaTable state={gameState.state} playerId={playerId} room={room} />;
}

function NanaTable({ state, playerId, room }: { state: NanaStateView; playerId: string; room: RoomInfo }) {
  const { sendMove, gameResult } = useRoom();
  const compact = useCompactGame(720);
  const playersRef = useRef(room.players);
  playersRef.current = room.players;

  const resolveColor = useResolvedPlayerColors(room.players);

  const getName = useCallback(
    (pid: string) => playersRef.current.find((p) => p.id === pid)?.name ?? pid,
    [],
  );

  const getPlayerColor = useCallback((pid: string) => {
    const i = playersRef.current.findIndex((p) => p.id === pid);
    const fallback = PLAYER_COLORS[(i >= 0 ? i : 0) % PLAYER_COLORS.length];
    return resolveColor(pid, fallback);
  }, [resolveColor]);

  // ── 計算 ──────────────────────────────────────────────────────────
  const pendingResult = state.pendingResult ?? null;
  const isMyTurn = state.playerIds[state.currentPlayerIndex] === playerId && !state.finished && !gameResult;
  const displayFlipEntries = useMemo(
    () => state.turnFlips.map((flip) => ({
      flip,
      number: findVisibleCardNumber(state, flip.cardId),
    })),
    [state]
  );
  const displayTurnFlips = useMemo(
    () => displayFlipEntries.map((e) => e.flip),
    [displayFlipEntries]
  );
  const displayTurnFlipNumbers = useMemo(
    () => Object.fromEntries(displayFlipEntries.map((e) => [e.flip.cardId, e.number])),
    [displayFlipEntries]
  );
  const displayTurnFlipIds = useMemo(
    () => new Set(displayTurnFlips.map((f) => f.cardId)),
    [displayTurnFlips]
  );
  const myColor = useMemo(() => getPlayerColor(playerId), [getPlayerColor, playerId]);
  const currentPlayerName = getName(state.playerIds[state.currentPlayerIndex]);

  // ── ムーブ送信 ────────────────────────────────────────────────────
  const handleFlipField = useCallback((index: number) => {
    sendMove({ type: "flip-field", fieldIndex: index } as NanaMove);
  }, [sendMove]);
  const handleFlipHand = useCallback((targetPlayerId: string, position: "min" | "max") => {
    sendMove({ type: "flip-hand", targetPlayerId, position } as NanaMove);
  }, [sendMove]);
  const handleConfirm = useCallback(() => {
    sendMove({ type: "confirm" } as NanaMove);
  }, [sendMove]);

  const field = (
    <FieldGrid
      compact={compact}
      cardW={76}
      cardH={101}
      fieldCards={state.fieldCards}
      isMyTurn={isMyTurn}
      pendingResult={pendingResult}
      displayTurnFlipIds={displayTurnFlipIds}
      displayTurnFlipNumbers={displayTurnFlipNumbers}
      onFlipField={handleFlipField}
    />
  );

  const history = (
    <TurnFlipsSection
      flips={displayTurnFlips}
      state={state}
      resolvedNumbers={displayTurnFlipNumbers}
      getPlayerColor={getPlayerColor}
    />
  );
  const hand = (
    <HandFooter
      state={state}
      playerId={playerId}
      myColor={myColor}
      isMyTurn={isMyTurn}
      onFlipHand={handleFlipHand}
    />
  );
  const prompt = (
    <>
      <ConfirmBanner isMyTurn={isMyTurn} pendingResult={pendingResult} onConfirm={handleConfirm} />
      <GuideBanner isMyTurn={isMyTurn} pendingResult={pendingResult} turnFlipsCount={state.turnFlips.length} compact={compact} />
    </>
  );

  // ── デスクトップレイアウト ──────────────────────────────────────────
  if (!compact) {
    return (
      <>
        <main
          style={{
            position: "fixed",
            top: `${APP_HEADER_HEIGHT}px`,
            left: 0,
            right: "var(--sidebar-right-offset, 0px)",
            bottom: `${NANA_HAND_FOOTER_HEIGHT_DESKTOP}px`,
            display: "flex",
            minHeight: 0,
            overflow: "hidden",
            background: C.bg,
            fontFamily: FONT,
          }}
        >
          {/* 左サイドバー */}
          <aside
            style={{
              width: 240,
              flexShrink: 0,
              borderRight: `1px solid ${C.border}`,
              background: "white",
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 20,
              overflowY: "auto",
              minHeight: 0,
              height: "auto",
            }}
          >
            {/* ロゴ */}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  padding: "4px 8px",
                  background: C.primary,
                  borderRadius: 8,
                  fontSize: 14,
                  fontWeight: 900,
                  color: "white",
                  fontFamily: FONT,
                  letterSpacing: "0.03em",
                  flexShrink: 0,
                }}
              >
                ナナ
              </div>
              <h1 style={{ fontSize: 20, fontWeight: 900, color: C.primary, margin: 0, fontFamily: FONT }}>
                <span style={{ color: C.muted, fontWeight: 400, fontSize: 14 }}>Nana</span>
              </h1>
            </div>

            <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
              <StatusPanel
                state={state}
                playerId={playerId}
                currentPlayerName={currentPlayerName}
              />
              <RulesPanel />
            </div>
          </aside>

          {/* センター */}
          <section
            style={{
              flex: 1,
              background: C.bg,
              padding: 20,
              display: "grid",
              gridTemplateRows: "102px minmax(212px, 1fr) 84px",
              rowGap: 16,
              overflowY: "auto",
              minHeight: 0,
              height: "auto",
            }}
          >
            {history}
            <div
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {field}
            </div>
            <div
              style={{
                height: 84,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 8,
              }}
            >
              {prompt}
            </div>
          </section>
        </main>

        {/* 手札フッター */}
        <div
          style={{
            position: "fixed",
            left: 0,
            right: "var(--sidebar-right-offset, 0px)",
            bottom: 0,
            height: NANA_HAND_FOOTER_HEIGHT_DESKTOP,
            background: "white",
          }}
        >
          {hand}
        </div>
        {gameResult && <GameResultOverlay />}
      </>
    );
  }

  return (
    <>
      <CompactTable
        state={state}
        finished={state.finished || !!gameResult}
        playerId={playerId}
        getName={getName}
        getPlayerColor={getPlayerColor}
        onFlipHand={handleFlipHand}
        history={history}
        field={field}
        prompt={prompt}
        hand={hand}
      />
      {gameResult && (
        <GameResultOverlay>
          {state.finished && <CollectedSets state={state} playerId={playerId} getName={getName} getPlayerColor={getPlayerColor} />}
        </GameResultOverlay>
      )}
    </>
  );
}
