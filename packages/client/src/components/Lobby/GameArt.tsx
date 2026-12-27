import { useState } from "react";
import { GameIcon } from "./GameIcon";

// 新しいゲームは画像がなくても、登録アイコンまたは従来の識別図を表示する。
export function GameArt({ gameId }: { gameId: string }) {
  const [failed, setFailed] = useState<string>();
  return (
    <div className="bb-game-art" aria-hidden>
      {failed === gameId ? <GameIcon gameId={gameId} /> : (
        <img
          src={`/lobby/${gameId}.webp`}
          alt=""
          width={760}
          height={504}
          loading="lazy"
          onError={() => setFailed(gameId)}
        />
      )}
    </div>
  );
}
