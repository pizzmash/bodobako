import { simulateRobotMove } from "@bodobako/shared";
import type { Direction, HyperRobotMove, HyperRobotState, Position, RobotColor } from "@bodobako/shared";
import { useEffect, useRef, useState } from "react";
import { DIRECTIONS, ROBOT_ORDER } from "../constants";

const ARROWS: Record<string, Direction> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
};

export function useRobotControls(state: HyperRobotState, enabled: boolean, send: (move: HyperRobotMove) => void) {
  const [choice, setChoice] = useState<{ turn: number; color: RobotColor | null } | null>(null);
  const pending = useRef<HyperRobotState | null>(null);
  const turn = state.bids[state.currentBidIndex]?.orderId ?? -1;
  const target = state.currentTarget?.color;
  const initial = target && target !== "rainbow" ? target : null;
  const selected = enabled ? (choice?.turn === turn ? choice.color : initial) : null;
  const select = (color: RobotColor | null) => setChoice({ turn, color });
  const destinations: Partial<Record<Direction, Position>> = {};

  if (selected) {
    const from = state.robots[selected];
    for (const dir of DIRECTIONS) {
      const to = simulateRobotMove(state.robots, state.rightWalls, state.bottomWalls, selected, dir);
      if (from.row !== to.row || from.col !== to.col) destinations[dir] = to;
    }
  }

  function move(direction: Direction) {
    // 応答を受け取る前の連打では同一局面から2手送らない。
    if (!selected || !destinations[direction] || pending.current === state) return;
    pending.current = state;
    send({ type: "move-robot", color: selected, direction, moveCount: state.moveCount });
  }

  useEffect(() => {
    if (!enabled) {
      // 未達のまま切断すると復帰時に同じ局面が再利用される。再送できるようにする。
      pending.current = null;
      return;
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (e.target instanceof HTMLElement) {
        if (e.target.isContentEditable || e.target.closest('input, textarea, select, ol[tabindex], ul[tabindex], [role="region"][tabindex]')) return;
      }
      if (document.querySelector("dialog[open], [role=dialog]")) return;
      if (e.key === "Escape") select(null);
      else if (/^[1-5]$/.test(e.key)) select(ROBOT_ORDER[Number(e.key) - 1]);
      else if (Object.hasOwn(ARROWS, e.key)) {
        e.preventDefault();
        if (!e.repeat) move(ARROWS[e.key]);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return { enabled, selected, select, destinations, move };
}

export type RobotControls = ReturnType<typeof useRobotControls>;
