import type { Direction, RobotColor } from "@bodobako/shared";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bot } from "lucide-react";
import { DIRECTIONS, ROBOT_COLORS, ROBOT_LABELS, ROBOT_ORDER } from "./constants";

export interface RobotInput {
  selectedRobot: RobotColor | null;
  validDirs: Direction[];
  onSelectRobot?: (color: RobotColor) => void;
  onMoveRobot?: (direction: Direction) => void;
}

const arrows = {
  left: { Icon: ArrowLeft, label: "左" },
  up: { Icon: ArrowUp, label: "上" },
  down: { Icon: ArrowDown, label: "下" },
  right: { Icon: ArrowRight, label: "右" },
};

export function RobotControls({ selectedRobot, validDirs, onSelectRobot, onMoveRobot }: RobotInput) {
  return (
    <>
      <div role="group" aria-label="ロボットを選択" className="grid grid-cols-5 gap-1">
        {ROBOT_ORDER.map(color => {
          const active = color === selectedRobot;
          const tint = ROBOT_COLORS[color];
          return (
            <button
              key={color}
              aria-label={`${ROBOT_LABELS[color]}のロボット`}
              aria-pressed={active}
              disabled={!onSelectRobot}
              className="flex min-h-11 items-center justify-center gap-1 rounded-xl border text-xs font-bold"
              style={{
                color: active ? "#0f172a" : "white",
                borderColor: active ? "white" : `${tint}88`,
                background: active ? tint : `${tint}22`,
              }}
              onClick={() => onSelectRobot?.(color)}
            >
              <Bot size={20} color={active ? "#0f172a" : tint} aria-hidden />{ROBOT_LABELS[color]}
            </button>
          );
        })}
      </div>
      <div role="group" aria-label="ロボットを移動" className="grid grid-cols-4 gap-1">
        {DIRECTIONS.map(direction => {
          const { Icon, label } = arrows[direction];
          return (
            <button
              key={direction}
              className="grid min-h-11 place-items-center rounded-xl border border-indigo-400/50 bg-indigo-600 text-white disabled:bg-indigo-950 disabled:text-indigo-300/40"
              aria-label={`${label}に移動`}
              disabled={!validDirs.includes(direction)}
              onClick={() => onMoveRobot?.(direction)}
            >
              <Icon size={24} strokeWidth={2.5} aria-hidden />
            </button>
          );
        })}
      </div>
    </>
  );
}
