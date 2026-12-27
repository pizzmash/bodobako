import { useLayoutEffect, useState } from "react";

// サーバーの残り時間を端末の時計に換算し、表示の秒数が変わるときだけ更新する。
export function useDeadline(deadline: number | null, serverNow?: number, preview = false) {
  const [remaining, setRemaining] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (deadline == null) {
      setRemaining(null);
      return;
    }
    // Game Lab の再生は手を進めたときだけ時刻が変わる。実時間で操作不能にしない。
    if (preview && serverNow != null) {
      setRemaining(Math.max(0, Math.ceil((deadline - serverNow) / 1000)));
      return;
    }
    const expires = serverNow == null ? deadline : Date.now() + (deadline - serverNow);
    let timer: number | undefined;
    function tick() {
      window.clearTimeout(timer);
      const ms = Math.max(0, expires - Date.now());
      setRemaining(Math.ceil(ms / 1000));
      if (ms > 0) timer = window.setTimeout(tick, ms % 1000 || 1000);
    }
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [deadline, serverNow, preview]);
  return remaining;
}
