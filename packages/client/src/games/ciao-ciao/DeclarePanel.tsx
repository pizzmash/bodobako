import type { DiceValue } from "@bodobako/shared";
import { useCallback, useState } from "react";
import { CC, FONT_HEADLINE } from "./constants";
import { DiceFace } from "./DiceFace";

interface DeclarePanelProps {
  compact: boolean;
  myRoll: DiceValue;
  onDeclare: (value: 1 | 2 | 3 | 4) => void;
}

export function DeclarePanel({ compact, myRoll, onDeclare }: DeclarePanelProps) {
  const [selected, setSelected] = useState<1 | 2 | 3 | 4 | null>(null);

  const handleDeclare = useCallback(() => {
    if (selected !== null) onDeclare(selected);
  }, [selected, onDeclare]);

  return (
    <div
      className="ciao-declare backdrop-blur-xl rounded-3xl px-6 py-5 shadow-2xl
                 border border-white/10 max-w-[360px] w-full"
    >
      <div className="ciao-private-roll">
        <div className="ciao-roll-info flex items-center gap-2 text-sm mb-3" style={compact ? { color: CC.onSurfaceVariant } : undefined}>
          あなたの出目:
          <DiceFace value={myRoll} size="sm" />
        </div>
        {myRoll === "x" && (
          <div
            className="ciao-warning rounded-lg px-3 py-2 mb-3 text-sm font-medium"
            style={compact ? { background: `${CC.errorContainer}1a`, color: CC.error } : undefined}
          >
            ×は必ずウソになります
          </div>
        )}
      </div>

      {/* 1〜4 選択 */}
      <div className="ciao-numbers grid grid-cols-2 gap-2.5">
        {([1, 2, 3, 4] as const).map((n) => (
          <button
            key={n}
            aria-pressed={selected === n}
            onClick={() => setSelected(n)}
            className="text-2xl font-black p-3 rounded-xl transition-all duration-200
                       active:scale-95 border-2"
            style={compact ? {
              background: selected === n ? CC.primary : CC.surfaceHighest,
              color: selected === n ? CC.onPrimary : CC.onSurface,
              borderColor: selected === n ? CC.primaryFixedDim : "transparent",
              fontFamily: FONT_HEADLINE,
            } : undefined}
          >
            {n}
          </button>
        ))}
      </div>

      {/* 確定ボタン */}
      <button
        disabled={!selected}
        onClick={handleDeclare}
        className="w-full font-extrabold text-sm py-3 rounded-full mt-3
                   transition-opacity duration-200 disabled:opacity-40"
        style={compact ? {
          background: selected ? CC.primary : CC.surfaceHighest,
          color: selected ? CC.onPrimary : CC.outline,
          fontFamily: FONT_HEADLINE,
        } : undefined}
      >
        「{selected ?? "?"}」と宣言する
      </button>
    </div>
  );
}
