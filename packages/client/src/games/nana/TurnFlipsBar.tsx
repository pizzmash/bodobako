import type { NanaStateView } from "@bodobako/shared";
import { withAlpha } from "../../lib/color";
import { C, FONT } from "./constants";
import { findVisibleCardNumber } from "./FieldCardView";

export function TurnFlipsBar({
  flips,
  state,
  resolvedNumbers,
  getPlayerColor,
}: {
  flips: NanaStateView["turnFlips"];
  state: NanaStateView;
  resolvedNumbers?: Record<number, number | null>;
  getPlayerColor: (pid: string) => string;
}) {
  const findNum = (cardId: number): number | null =>
    resolvedNumbers?.[cardId] ?? findVisibleCardNumber(state, cardId);

  return (
    <div className="nana-flips" role="group" aria-label="今ターンのカード">
      {[0, 1, 2].map((i) => {
        const flip = flips[i];
        if (!flip) return <div key={i} className="nana-slot" />;
        const num = findNum(flip.cardId);
        const handSource = flip.source.type === "hand" ? flip.source : null;
        const accentColor = handSource ? getPlayerColor(handSource.targetPlayerId) : C.primary;
        const source = handSource?.position.toUpperCase() ?? "場";
        return (
          <div
            key={i}
            className="nana-slot nana-card-revealed"
            style={{
              position: "relative",
              background: C.card,
              border: `2px solid ${accentColor}`,
              borderRadius: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: FONT,
              fontSize: "var(--nana-history-font, 22px)",
              fontWeight: 900,
              color: accentColor,
              boxShadow: `0 0 10px ${withAlpha(accentColor, 0.35)}`,
            }}
          >
            <span
              style={{
                position: "absolute",
                top: "var(--nana-history-inset, 4px)",
                left: "var(--nana-history-inset, 4px)",
                fontSize: 8,
                fontWeight: 900,
                lineHeight: 1,
                letterSpacing: "0.03em",
                color: "white",
                background: accentColor,
                borderRadius: 999,
                padding: "2px var(--nana-source-pad, 5px)",
                boxShadow: `0 2px 6px ${withAlpha(accentColor, 0.35)}`,
              }}
            >
              {source}
            </span>
            {num ?? "?"}
          </div>
        );
      })}
    </div>
  );
}
