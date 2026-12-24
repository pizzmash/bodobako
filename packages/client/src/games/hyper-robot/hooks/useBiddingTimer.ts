import type { GamePlayerView, HyperRobotMove } from "@bodobako/shared";
import { useEffect, useState } from "react";
import { BIDDING_TIME_SEC } from "../constants";

export function useBiddingTimer(
  state: GamePlayerView<"hyper-robot"> | null,
  sendMove: (move: HyperRobotMove) => void,
) {
  const active = state?.phase === "bidding" && (state.bids.length > 0 || state.isRetry);
  const version = state?.timerVersion;
  const remainingMs = Math.max(0, BIDDING_TIME_SEC * 1000 - (state?.timerElapsedMs ?? 0));
  const [seconds, setSeconds] = useState(() => Math.ceil(remainingMs / 1000));

  useEffect(() => {
    if (!active) {
      setSeconds(BIDDING_TIME_SEC);
      return;
    }
    // サーバーから受け取った残り時間を起点に、タブ休止中の経過も反映する。
    const deadline = performance.now() + remainingMs;
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const ms = Math.max(0, deadline - performance.now());
      setSeconds(Math.ceil(ms / 1000));
      if (ms === 0) {
        timer = setTimeout(() => sendMove({ type: "end-bidding" }), 0);
      } else {
        timer = setTimeout(tick, Math.ceil(ms % 1000 || 1000));
      }
    }
    tick();
    return () => clearTimeout(timer);
  }, [active, version, remainingMs, sendMove]);

  return seconds;
}
