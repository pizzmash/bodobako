import type { Direction, HyperRobotState, Position } from "@bodobako/shared";
import type { LucideIcon } from "lucide-react";
import { memo, useId } from "react";
import { BOARD_SIZE, coordinates, DIRECTIONS, DIRECTION_ICONS, DIRECTION_LABELS, ROBOT_LABELS, ROBOT_ORDER, TARGET_COLORS } from "./constants";
import type { RobotControls } from "./hooks/useRobotControls";
import { RobotBadge } from "./RobotBadge";
import { CenterChip } from "./TargetChip";

interface GridProps {
  state: HyperRobotState;
  controls?: RobotControls;
  icons: Map<number, LucideIcon>;
}

const CELL = 40;
const SIDE = BOARD_SIZE * CELL;
const indices = Array.from({ length: BOARD_SIZE }, (_, i) => i);
const gridLines = indices.slice(1).map((i) => `M${i * CELL} 0V${SIDE}M0 ${i * CELL}H${SIDE}`).join("");
const pct = (cells: number) => `${cells * 100 / BOARD_SIZE}%`;
const center = (n: number) => (n + 0.5) * CELL;

function wallPath(walls: boolean[][], vertical: boolean) {
  return walls.map((row, r) => row.map((wall, c) => {
    if (!wall) return "";
    return vertical ? `M${(c + 1) * CELL} ${r * CELL}v${CELL}` : `M${c * CELL} ${(r + 1) * CELL}h${CELL}`;
  }).join("")).join("");
}

const BoardSurface = memo(function BoardSurface({ state, icons }: Pick<GridProps, "state" | "icons">) {
  const id = useId();
  const walls = wallPath(state.rightWalls, true) + wallPath(state.bottomWalls, false);
  const last = state.steps?.at(-1);
  return (
    <svg aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${SIDE} ${SIDE}`}>
      <defs>
        <pattern id={id + "-grid"} width="80" height="80" patternUnits="userSpaceOnUse">
          <rect width="80" height="80" fill="#172b43" />
          <path d="M0 0h40v40H0ZM40 40h40v40H40Z" fill="#1b314b" />
        </pattern>
        <pattern id={id + "-stripe"} width="14" height="14" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
          <rect width="7" height="14" fill="#49647c" />
        </pattern>
        <linearGradient id={id + "-spectrum"} x1="0" y1="0" x2="1" y2="1">
          {["#ff717a", "#ffcf54", "#59e299", "#65baff", "#c4a5ff"].map((color, i) =>
            <stop key={color} offset={i / 4} stopColor={color} />)}
        </linearGradient>
      </defs>
      <rect width={SIDE} height={SIDE} rx="5" fill={`url(#${id}-grid)`} />
      <path d={gridLines} stroke="#3c526c" fill="none" vectorEffect="non-scaling-stroke" />
      {/* 中央4マスは移動できない。出題がなければ空のトレイを表示する。 */}
      <rect x="280" y="280" width="80" height="80" fill="#0c192a" />
      <rect x="284" y="284" width="72" height="72" rx="6" fill={`url(#${id}-stripe)`} opacity=".58" />
      <circle cx="320" cy="320" r="35" fill="#081322" stroke="#415971" strokeWidth="1.5" />

      {last && (
        <path d={`M${center(last.from.col)} ${center(last.from.row)}L${center(last.to.col)} ${center(last.to.row)}`}
          stroke={TARGET_COLORS[last.color]} strokeDasharray="2 9" strokeWidth="3" strokeLinecap="round" opacity=".7" />
      )}
      {state.allTargets.map((mark) => {
        const Icon = icons.get(mark.id);
        if (!Icon) return null;
        const active = state.currentTarget?.id === mark.id;
        const color = mark.color === "rainbow" ? `url(#${id}-spectrum)` : TARGET_COLORS[mark.color];
        return (
          <g key={mark.id} transform={`translate(${center(mark.position.col)} ${center(mark.position.row)})`}>
            {active && (
              <>
                <rect x="-19" y="-19" width="38" height="38" fill={color} opacity=".35" />
                <circle r="15.5" stroke="white" strokeWidth="2" fill={color} />
                <path className="hr-reticle" d="M-25-14v-11h11m28 0h11v11m0 28v11H14m-28 0h-11V14"
                  stroke="#fff6b5" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
            <g opacity={active ? 1 : state.currentTarget ? 0.45 : 0.76}>
              <Icon x="-10.5" y="-10.5" size={21} color={active ? "#102036" : color} strokeWidth={active ? 2.8 : 2.2} />
            </g>
          </g>
        );
      })}
      {/* 壁の端は隣のマスの中心にはみ出さない。線の交点を揃えて角を閉じる。 */}
      <g fill="none" strokeLinecap="round">
        <path d={walls} stroke="#07182e" strokeWidth="8" />
        <path d={walls} stroke="#93acc4" strokeWidth="5.3" />
        <path d={walls} stroke="#eff8ff" strokeWidth="3.8" transform="translate(0 -0.65)" />
      </g>
      <rect width={SIDE} height={SIDE} rx="4" fill="none" stroke="#a9c2d9" strokeWidth="3.5" />
    </svg>
  );
});

function Route({ from, to, dir, goal, onMove }: {
  from: Position; to: Position; dir: Direction; goal?: Position; onMove: () => void;
}) {
  const Icon = DIRECTION_ICONS[dir];
  const vertical = from.col === to.col;
  const length = Math.abs(from.col - to.col) + Math.abs(from.row - to.row);
  const atGoal = to.row === goal?.row && to.col === goal.col;
  return (
    <button type="button" className="hr-route" data-dir={dir} data-goal={atGoal}
      aria-label={`${DIRECTION_LABELS[dir]}へ移動、停止位置 ${coordinates(to)}`}
      style={{
        left: pct(Math.min(from.col + (dir === "right" ? 1 : 0), to.col)),
        top: pct(Math.min(from.row + (dir === "down" ? 1 : 0), to.row)),
        width: pct(vertical ? 1 : length), height: pct(vertical ? length : 1),
      }}
      onClick={onMove}>
      <span style={{ width: vertical ? "100%" : `${100 / length}%`, height: vertical ? `${100 / length}%` : "100%" }}>
        {!atGoal && <Icon size="72%" strokeWidth={3} />}
      </span>
    </button>
  );
}

export function HyperRobotGrid({ state, controls, icons }: GridProps) {
  const selected = controls?.selected;
  const target = state.currentTarget;
  const goal = target?.position;
  return (
    <div className="hr-board-space">
      <section className="hr-board" aria-label="16×16の盤面">
        <div className="hr-plane">
          <div aria-hidden="true" className="hr-cols">
            {indices.map((i) => <span key={i} data-goal={goal?.col === i}>{String.fromCharCode(65 + i)}</span>)}
          </div>
          <div aria-hidden="true" className="hr-rows">
            {indices.map((i) => <span key={i} data-goal={goal?.row === i}>{i + 1}</span>)}
          </div>
          <BoardSurface state={state} icons={icons} />
          {target && <CenterChip target={target} Icon={icons.get(target.id)} />}
          {selected && DIRECTIONS.map((dir) => {
            const to = controls.destinations[dir];
            return to && <Route key={dir} dir={dir} from={state.robots[selected]} to={to} goal={goal} onMove={() => controls.move(dir)} />;
          })}
          {ROBOT_ORDER.map((color) => {
            const pos = state.robots[color];
            const label = `${ROBOT_LABELS[color]}ロボット ${coordinates(pos)}`;
            return (
              <button type="button" key={color} disabled={!controls?.enabled} aria-label={`盤上の${label}`}
                title={label} aria-pressed={color === selected} className="hr-piece"
                style={{ transform: `translate(${pos.col * 100}%,${pos.row * 100}%)` }}
                onClick={() => controls?.select(color)}>
                <RobotBadge size="100%" color={color} />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
