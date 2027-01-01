import { Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { ResultActions, type ResultActionsProps } from "./ResultActions";

interface GameResultCardProps extends ResultActionsProps {
  result: "win" | "lose" | "draw";
  winnerName?: ReactNode;
  /** 複数の勝者や全員敗北など、ゲーム固有の結果を表示する。 */
  heading?: ReactNode;
}

export function GameResultCard({ result, winnerName, heading, ...actions }: GameResultCardProps) {
  return (
    <div
      className="bb bb-result my-2 flex max-w-full flex-col items-center gap-3 px-3 py-4 min-[980px]:gap-5 min-[980px]:px-6 min-[980px]:py-8"
      data-game-heading={!!heading || undefined}
      role="status"
      aria-live="polite"
    >
      {heading ?? (
        <>
          {result === "win" && (
            <Trophy size={44} strokeWidth={1.75} className="text-amber-600 [@media(max-height:480px)]:hidden" aria-hidden />
          )}
          <div className="w-full max-h-[20dvh] overflow-y-auto text-balance text-xl font-bold tracking-tight min-[980px]:text-2xl">
            {result === "win"
              ? "あなたの勝ちです！"
              : result === "draw"
                ? "引き分けです"
                : <>{winnerName ?? "相手"} の勝ちです</>}
          </div>
        </>
      )}
      <ResultActions {...actions} />
    </div>
  );
}
