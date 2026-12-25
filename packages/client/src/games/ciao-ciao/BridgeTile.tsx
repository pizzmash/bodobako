import { ChevronRight } from "lucide-react";
import { forwardRef } from "react";
import { Meeple } from "./Meeple";
import { MeepleBubble } from "./MeepleBubble";

interface BridgeTileProps {
  compact: boolean;
  index: number;
  meeples: { playerId: string }[];
  isHighlighted?: boolean;
  getName: (pid: string) => string;
  getPhotoURL: (pid: string) => string | undefined;
  getMeepleColor: (pid: string) => string;
}

export const BridgeTile = forwardRef<HTMLDivElement, BridgeTileProps>(
  function BridgeTile({ compact, index, meeples, isHighlighted, getName, getPhotoURL, getMeepleColor }, ref) {
    const isStart = index === 0;
    const label = isStart ? "START" : String(index);
    return (
      <div
        ref={ref}
        role="group"
        aria-label={label + (isHighlighted ? " 移動先" : "")}
        data-step={index}
        className={compact ? "ciao-step" : "ciao-straight-step flex flex-col items-center shrink-0"}
        style={compact ? { gridArea: `step${index}` } : undefined}
      >
        <div className={`ciao-deck ${isStart ? "ciao-stone" : index % 2 ? "ciao-walnut" : "ciao-oak"}${isHighlighted ? " ciao-tile-glow" : ""}`}>
          <span className="ciao-inscription pointer-events-none select-none">{label}</span>
          {!isStart && <><i className="ciao-pin" /><i className="ciao-pin" /></>}
          <div className="ciao-pieces">
            {meeples.map(({ playerId }) => (
              <span key={playerId} role="img" aria-label={getName(playerId)}>
                <Meeple color={getMeepleColor(playerId)} size={24} />
              </span>
            ))}
          </div>
        </div>
        {compact && <ChevronRight className="ciao-direction" size={14} strokeWidth={3} aria-hidden />}
        {!compact && meeples.length > 0 && (
          <div className="flex gap-0.5 mt-0.5" style={{ transformStyle: "flat" }}>
            {meeples.map(({ playerId }) => (
              <MeepleBubble
                key={playerId}
                name={getName(playerId)}
                photoURL={getPhotoURL(playerId)}
                color={getMeepleColor(playerId)}
              />
            ))}
          </div>
        )}
      </div>
    );
  }
);
