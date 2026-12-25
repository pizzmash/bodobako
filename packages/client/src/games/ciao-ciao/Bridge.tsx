import type { CiaoCiaoStateView } from "@bodobako/shared";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BridgeTile } from "./BridgeTile";
import "./bridge.css";
import { GoalArea } from "./GoalArea";
import { Meeple } from "./Meeple";

interface BridgeProps {
  compact: boolean;
  state: CiaoCiaoStateView;
  highlightedTile?: number | null;
  getName: (pid: string) => string;
  getPhotoURL: (pid: string) => string | undefined;
  /** プレイヤーIDをコマ色に解決する関数（ユーザー設定カラー優先） */
  getMeepleColor: (pid: string) => string;
  onAnimatingChange?: (animating: boolean) => void;
}

/** 空中コマの状態 */
interface InFlightMeeple {
  pid: string;
  /** タイルインデックスの経路 (0=START, 1-9=橋, 10=GOAL) */
  path: number[];
  /** 現在のステップ (path[step] が現在位置) */
  step: number;
  isFalling: boolean;
}

export function Bridge({ compact, state, highlightedTile, getName, getPhotoURL, getMeepleColor, onAnimatingChange }: BridgeProps) {
  const tileRefs = useRef<(HTMLDivElement | null)[]>(Array(11).fill(null));
  const prevStateRef = useRef<CiaoCiaoStateView | null>(null);
  const [inFlight, setInFlight] = useState<InFlightMeeple[]>([]);

  // 最後のコマの移動中に、勝敗画面が一瞬先に表示されないよう描画前に通知する。
  useLayoutEffect(() => {
    onAnimatingChange?.(inFlight.length > 0);
  }, [inFlight.length, onAnimatingChange]);

  // 移動検出: bridgePositions / goalSlots / goals / phase が変わったとき実行
  useLayoutEffect(() => {
    const prev = prevStateRef.current;
    const wasRevealing = prev?.phase === "revealing";
    const newFlights: InFlightMeeple[] = [];

    if (prev !== null) {
      for (const pid of state.playerIds) {
        const prevBridgePos = prev.bridgePositions[pid]; // null=橋上なし
        const currBridgePos = state.bridgePositions[pid];
        const prevGoals = prev.goals[pid] ?? 0;
        const currGoals = state.goals[pid] ?? 0;

        if (prevBridgePos === undefined) continue;

        // 1. ゴール到達: goals が増加した
        if (currGoals > prevGoals && prevBridgePos !== null) {
          const path: number[] = [];
          for (let i = prevBridgePos; i <= 10; i++) path.push(i);
          newFlights.push({ pid, path, step: 0, isFalling: false });
          continue;
        }

        // 2a. ゴールコマ喪失: revealing後にgoalsが減った（橋上コマなし → ゴール没収ペナルティ）
        if (wasRevealing && prevGoals > currGoals && prevBridgePos === null) {
          newFlights.push({ pid, path: [10], step: 0, isFalling: true });
          continue;
        }

        // 2b. 落下: revealing後にコマが消えた・スタートに戻った・スタートから交代した
        if (wasRevealing && prevBridgePos !== null) {
          const stockDecreased = (state.stocks[pid] ?? 0) < (prev.stocks[pid] ?? 0);
          const fallenFromBridge = prevBridgePos > 0 && (currBridgePos === null || currBridgePos === 0);
          const fallenFromStart = prevBridgePos === 0 &&
            (currBridgePos === null || (currBridgePos === 0 && stockDecreased));
          if (fallenFromBridge || fallenFromStart) {
            newFlights.push({ pid, path: [prevBridgePos], step: 0, isFalling: true });
            continue;
          }
        }

        // 3. 通常前進
        if (
          prevBridgePos !== null &&
          currBridgePos !== null &&
          currBridgePos > prevBridgePos
        ) {
          const path: number[] = [];
          for (let i = prevBridgePos; i <= currBridgePos; i++) path.push(i);
          newFlights.push({ pid, path, step: 0, isFalling: false });
        }
      }
    }

    // 検出後に前回状態を更新（次回比較のため）
    prevStateRef.current = state;

    if (newFlights.length > 0) {
      setInFlight(newFlights);
    }
  }, [state.bridgePositions, state.goalSlots, state.goals, state.phase, state.playerIds]);

  // ステップ進行 (150ms/マス)
  useEffect(() => {
    if (inFlight.length === 0) return;

    const allAtEnd = inFlight.every((f) => f.step >= f.path.length - 1);
    if (allAtEnd) {
      const delay = inFlight.some((f) => f.isFalling) ? 900 : 250;
      const t = setTimeout(() => setInFlight([]), delay);
      return () => clearTimeout(t);
    }

    const t = setTimeout(() => {
      setInFlight((prev) =>
        prev.map((f) =>
          f.step < f.path.length - 1 ? { ...f, step: f.step + 1 } : f,
        ),
      );
    }, 150);
    return () => clearTimeout(t);
  }, [inFlight]);

  // 空中コマのpid集合 (タイル上の静止コマから除外するため)
  const inFlightPids = useMemo(() => new Set(inFlight.map((f) => f.pid)), [inFlight]);

  // タイルごとの静止コマ (空中を除く)
  const tileMeeples = useMemo(() => {
    const map: Record<number, { playerId: string }[]> = {};
    for (let i = 0; i <= 9; i++) map[i] = [];
    for (const pid of state.playerIds) {
      if (inFlightPids.has(pid)) continue;
      const pos = state.bridgePositions[pid];
      if (pos !== null && pos >= 0 && pos <= 9) {
        map[pos].push({ playerId: pid });
      }
    }
    return map;
  }, [state.bridgePositions, state.playerIds, inFlightPids]);

  // ゴール関連アニメーション中のpid集合
  // - goalFalling: ゴールコマが落下中 (path[0]===10 && isFalling)
  // - goalArriving: ゴールへ移動中 (path[-1]===10 && !isFalling)
  const goalFallingPids = useMemo(
    () => new Set(inFlight.filter((f) => f.isFalling && f.path[0] === 10).map((f) => f.pid)),
    [inFlight],
  );
  const goalArrivingPids = useMemo(
    () => new Set(inFlight.filter((f) => !f.isFalling && f.path[f.path.length - 1] === 10).map((f) => f.pid)),
    [inFlight],
  );

  // ゴールコマ:
  //   - ゴール到着アニメーション中のpidの最新1コマ（最大slotのもの）を除外
  //   - ゴール落下アニメーション中のpidの最古1コマ（最小slotのもの）を除外
  const goalMeeples = useMemo(() => {
    // ゴール到着中: 同pidの最大スロットを1件非表示
    const arrivalHideSlots = new Set<number>();
    for (const pid of goalArrivingPids) {
      const slots = state.goalSlots.filter((s) => s.playerId === pid);
      if (slots.length === 0) continue;
      const maxSlot = slots.reduce((a, b) => (a.slot > b.slot ? a : b));
      arrivalHideSlots.add(maxSlot.slot);
    }

    // ゴール落下中: 同pidの最小スロットを1件非表示
    const fallingHideSlots = new Set<number>();
    for (const pid of goalFallingPids) {
      const slots = state.goalSlots.filter((s) => s.playerId === pid);
      if (slots.length === 0) continue;
      const minSlot = slots.reduce((a, b) => (a.slot < b.slot ? a : b));
      fallingHideSlots.add(minSlot.slot);
    }

    return state.goalSlots
      .filter((s) => !arrivalHideSlots.has(s.slot) && !fallingHideSlots.has(s.slot))
      .map((s) => ({
        playerId: s.playerId,
        color: getMeepleColor(s.playerId),
      }));
  }, [state.goalSlots, state.playerIds, goalFallingPids, goalArrivingPids, getMeepleColor]);

  /** 橋の左上を基準に、コマが通る位置を返す。折り返す橋では数字の下を通る。 */
  function getTilePos(tileIndex: number): { x: number; y: number } | null {
    const el = tileRefs.current[tileIndex];
    if (!el) return null;
    return {
      x: el.offsetLeft + el.offsetWidth / 2,
      y: el.offsetTop + (compact ? el.offsetHeight * .7 - 12 : 6),
    };
  }

  // 並べ方にかかわらず移動先は実際のタイルの位置から求める。
  const movingPieces = inFlight.map((f) => {
    const pos = getTilePos(f.path[f.step]);
    if (!pos) return null;
    const color = getMeepleColor(f.pid);
    const atEnd = f.step === f.path.length - 1;
    return (
      <div
        key={f.pid}
        className="pointer-events-none"
        style={{
          position: "absolute",
          left: pos.x - 12,
          top: pos.y,
          transition: f.step > 0 ? "left 0.13s ease-in-out, top 0.13s ease-in-out" : "none",
          zIndex: 20,
        }}
      >
        <Meeple
          color={color}
          size={24}
          falling={f.isFalling}
          className={atEnd && !f.isFalling ? "ciao-meeple-land" : ""}
        />
      </div>
    );
  });

  return (
    <div
      className={compact ? "ciao-path" : "relative flex items-start justify-center gap-1 px-4"}
      aria-label="橋"
      role="group"
    >
      {!compact && (
        <>
          <div className="ciao-rope" />
          <div className="ciao-rope ciao-rope-bottom" />
        </>
      )}
      {Array.from({ length: 10 }, (_, tileIdx) => (
        <BridgeTile
          key={tileIdx}
          ref={(el) => { tileRefs.current[tileIdx] = el; }}
          compact={compact}
          index={tileIdx}
          meeples={tileMeeples[tileIdx]}
          isHighlighted={highlightedTile === tileIdx}
          getName={getName}
          getPhotoURL={getPhotoURL}
          getMeepleColor={getMeepleColor}
        />
      ))}
      <GoalArea
        ref={(el) => { tileRefs.current[10] = el; }}
        compact={compact}
        getName={getName}
        goalMeeples={goalMeeples}
        isHighlighted={highlightedTile != null && highlightedTile > 9}
      />
      {movingPieces}
    </div>
  );
}
