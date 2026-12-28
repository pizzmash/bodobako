import { quacks as q } from "@bodobako/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { View } from "./rules";

export interface Feedback {
  key: number;
  drawn: boolean;
  placed?: q.Placement;
  returned?: q.Placement;
  chip?: q.Chip;
  message?: string;
  points: number;
  roll?: q.Face;
  burst: boolean;
}

function changes(before: q.Seat, now: q.Seat, key: number): Feedback | null {
  const drawn = now.draws > before.draws;
  const placed = now.landed > before.landed ? now.pot.at(-1) : undefined;
  const returned =
    now.white < before.white && now.landed === before.landed
      ? before.pot.find((t) => !now.pot.some((other) => other.pos === t.pos))
      : undefined;
  const burst = !before.stopped && now.stopped === "バースト";
  const roll =
    now.rolls.length > before.rolls.length
      ? now.rolls.at(-1)
      : !before.fortuneRoll && now.fortuneRoll
        ? now.fortuneRoll
        : undefined;
  const points = now.score - before.score;
  const red = now.red.length > before.red.length ? now.red.at(-1) : undefined;
  const chip = placed?.chip ?? returned?.chip ?? (now.held !== before.held ? now.held : null) ?? red;
  const message = placed
    ? `#${placed.pos}`
    : returned
      ? "袋へ"
      : red
        ? "保留"
        : now.retry === "used" && before.retry !== "used"
          ? "やり直しました"
          : undefined;
  if (!chip && !message && !points && !roll && !burst) return null;
  return { key, drawn, placed, returned, chip, message, points, roll, burst };
}

/** 画面に届いた本人の確定差分だけを短く表示。入力受付や抽選には関与しない。 */
export function useFeedback(view: View, me: q.Seat, enabled: boolean) {
  const [feedback, set] = useState<Feedback | null>(null);
  const { matchId, round, events } = view.board;
  const prev = useRef({ matchId, round, me, enabled });
  useLayoutEffect(() => {
    const old = prev.current;
    prev.current = { matchId, round, me, enabled };
    if (!enabled || !old.enabled || old.matchId !== matchId || old.round !== round || me.id !== old.me.id) {
      set(null);
      return;
    }
    if (me === old.me) return;
    const next = changes(old.me, me, events.length);
    if (next) set(next);
  }, [enabled, me, matchId, round, events.length]);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => set(null), 1800);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  return feedback;
}
