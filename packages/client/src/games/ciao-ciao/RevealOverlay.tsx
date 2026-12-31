import type { ChallengeResult } from "@bodobako/shared";
import { Z } from "../../styles/tokens";
import { CC, FONT_HEADLINE } from "./constants";
import { DiceFace } from "./DiceFace";

interface RevealOverlayProps {
  compact: boolean;
  result: ChallengeResult;
  declarerName: string;
  challengerName: string;
  isMyTurn: boolean;
  onAck: () => void;
}

export function RevealOverlay({
  compact,
  result,
  declarerName,
  challengerName,
  isMyTurn,
  onAck,
}: RevealOverlayProps) {
  const fallenName = result.wasLying ? declarerName : challengerName;

  return (
    <div
      role="dialog"
      aria-label="宣言の結果"
      className="absolute inset-0 flex flex-col items-center justify-center bg-black/30 backdrop-blur-sm"
      style={{ zIndex: Z.gameModal }}
    >
      <div
        className="ciao-verdict text-center rounded-3xl px-8 py-7 max-w-[380px] shadow-2xl"
        style={compact ? { background: `${CC.surfaceLow}f2`, color: CC.onSurfaceVariant } : undefined}
      >
        <DiceFace value={result.actualRoll} size="lg" animate />
        <h2
          className={`text-3xl font-black mt-2 ${result.wasLying ? "ciao-busted-shake" : ""}`}
          style={{ fontFamily: FONT_HEADLINE, color: compact ? (result.wasLying ? CC.error : CC.primary) : undefined }}
        >
          {result.wasLying ? "ウソだった！" : "本当だった！"}
        </h2>
        <p className="mt-1 text-sm">
          {fallenName} <span className="whitespace-nowrap">のコマが落下！</span>
        </p>
        {isMyTurn ? (
          <button
            onClick={onAck}
            className="mt-4 px-6 py-2.5 rounded-full font-bold text-sm
                       hover:scale-105 active:scale-95 transition-transform"
            style={compact ? { background: CC.primary, color: CC.onPrimary } : undefined}
          >
            OK
          </button>
        ) : (
          <p className="mt-3 text-xs text-stone-600">{declarerName} の確認待ち</p>
        )}
      </div>
    </div>
  );
}
