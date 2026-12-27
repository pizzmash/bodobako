import type { TargetMark } from "@bodobako/shared";
import { ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { coordinates, RAINBOW_COIN_BG, ROBOT_LABELS, TARGET_COLORS, TARGET_ICONS, TARGET_NAMES } from "./constants";
import { RobotBadge } from "./RobotBadge";

interface TargetChipProps {
  Icon: LucideIcon;
  color: string;
  size?: number;
}

export function TargetChip({ Icon, color, size = 18 }: TargetChipProps) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full text-[#101c31] shadow-[inset_0_1px_1px_#ffffffbf,inset_0_-2px_1px_#0002,0_1px_2px_#0f172a40]"
      style={{ width: size, height: size, background: color === TARGET_COLORS.rainbow ? RAINBOW_COIN_BG : color }}
    >
      <Icon size={size * 0.62} strokeWidth={2.5} />
    </span>
  );
}

function targetName(target: TargetMark, Icon: LucideIcon) {
  return TARGET_NAMES[target.color][TARGET_ICONS[target.color].indexOf(Icon)];
}

/** 盤面と同じマークを中央のトレイに載せる。目的地が駒で隠れても確認できる。 */
export function CenterChip({ target, Icon }: { target: TargetMark; Icon?: LucideIcon }) {
  if (!Icon) return null;
  const { color } = target;
  const rainbow = color === "rainbow";
  const name = targetName(target, Icon);
  const label = `${rainbow ? "どの色でも" : ROBOT_LABELS[color] + "ロボ"}、${name}、${coordinates(target.position)}`;
  return (
    <span role="img" className="hr-center-chip" aria-label={`中央の目的地チップ、${label}`}
      style={{ background: rainbow ? RAINBOW_COIN_BG : TARGET_COLORS[target.color] }}>
      <Icon size="60%" strokeWidth={2.6} aria-hidden="true" />
    </span>
  );
}

export function Objective({ target, Icon }: { target: TargetMark | null; Icon?: LucideIcon }) {
  if (!target || !Icon) {
    return (
      <div className="hr-objective">
        <RobotBadge color="blue" size={35} />
        <h1>ハイパーロボット</h1>
      </div>
    );
  }
  const { color, position } = target;
  const name = targetName(target, Icon);
  return (
    <h1 className="hr-objective" aria-live="polite">
      {color !== "rainbow" && <RobotBadge color={color} size={34} />}
      <span>{color === "rainbow" ? "どの色でも" : `${ROBOT_LABELS[color]}ロボ`}</span>
      <ArrowRight className="text-slate-400" size={17} aria-label="の目標" />
      <TargetChip Icon={Icon} color={TARGET_COLORS[color]} size={28} />
      <span>{name}</span>
      <span className="hr-coord">{coordinates(position)}</span>
    </h1>
  );
}
