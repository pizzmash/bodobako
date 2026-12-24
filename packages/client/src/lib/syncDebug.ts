import type { GameSync } from "@bodobako/shared";

// 本文、プレイヤー名、認証情報、接続先 URL は出力しない。
export function syncDebug(
  event: "open" | "close" | "send" | "receive" | "restore" | "apply" | "stale",
  type?: string,
  sync?: GameSync | null,
) {
  if (import.meta.env.DEV && localStorage.getItem("bodobako:debug") === "1") {
    console.debug("[room]", JSON.stringify({
      time: Date.now(), event, type, game: sync?.gameInstanceId, revision: sync?.revision,
    }));
  }
}
