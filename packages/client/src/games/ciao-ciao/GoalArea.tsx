import { Star } from "lucide-react";
import { forwardRef } from "react";
import { FONT_HEADLINE } from "./constants";
import { Meeple } from "./Meeple";

interface GoalAreaProps {
  compact: boolean;
  goalMeeples: { playerId: string; color: string }[];
  getName: (pid: string) => string;
  isHighlighted?: boolean;
}

export const GoalArea = forwardRef<HTMLDivElement, GoalAreaProps>(
  function GoalArea({ compact, goalMeeples, getName, isHighlighted }, ref) {
    return (
      <div
        ref={ref}
        className={compact ? "ciao-step" : "ciao-straight-step"}
        data-step={10}
        aria-label={isHighlighted ? "GOAL 移動先" : "GOAL"}
        role="group"
      >
        <div
          className={`ciao-goal flex flex-col items-center justify-center${isHighlighted ? " ciao-tile-glow" : ""}`}
          style={{ fontFamily: FONT_HEADLINE }}
        >
          <Star size={20} fill="#ffd040" color="#c89010" />
          <span className="font-black text-xs">GOAL</span>
          {goalMeeples.length > 0 && (
            <div className="ciao-pieces">
              {goalMeeples.map((m, i) => (
                <span key={i} role="img" aria-label={getName(m.playerId)}>
                  <Meeple color={m.color} size={14} wooden={!compact} />
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }
);
