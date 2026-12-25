import type { NanaStateView } from "@bodobako/shared";
import { Trophy } from "lucide-react";
import type { CSSProperties } from "react";
import { PlayingCard } from "../../components/PlayingCard";

type Position = "min" | "max";
interface HandActionsProps {
  name: string;
  pid: string;
  state: NanaStateView;
  isMyTurn: boolean;
  onFlip: (pos: Position) => void;
}

/** 同じ札を二度選ばないよう、今ターンに公開した札を除いて両端を決める。 */
export function unturnedCards(state: NanaStateView, pid: string) {
  return (state.hands[pid] ?? []).filter(c => !state.turnFlips.some(f => f.cardId === c.id));
}

function actionName(name: string, position: Position) {
  return `${name}の${position === "min" ? "最小" : "最大"}をめくる`;
}

/** サイドバーからも同じ両端を選択できる。残り1枚のときは最小のみ。 */
export function HandActions({ name, pid, state, isMyTurn, onFlip }: HandActionsProps) {
  const remaining = unturnedCards(state, pid).length;
  const canFlip = isMyTurn && !state.pendingResult && !state.finished;
  return (
    <div className="flex gap-1.5">
      {(["min", "max"] as const).map((pos, index) => (
        <button
          key={pos}
          className="nana-minmax-btn min-h-9 rounded-lg border bg-white px-2 text-xs font-bold text-slate-800"
          aria-label={actionName(name, pos)}
          disabled={!canFlip || remaining <= index}
          onClick={() => onFlip(pos)}
        >
          {pos === "min" ? "最小" : "最大"}
        </button>
      ))}
    </div>
  );
}

export function Sets({ numbers }: { numbers: number[] }) {
  if (!numbers.length) return null;
  return (
    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-800" aria-label="獲得セット">
      <Trophy size={13} aria-hidden="true" />
      {numbers.join("・")}
    </span>
  );
}

export function OpponentArea({
  playerColor, isCurrentPlayer, pid, name, state, isMyTurn, onFlip,
}: HandActionsProps & { isCurrentPlayer: boolean; playerColor: string }) {
  const cards = unturnedCards(state, pid);
  return (
    <div
      className="nana-seat"
      style={{ "--nana-color": playerColor } as CSSProperties}
      aria-current={isCurrentPlayer}
    >
      <div className="nana-caption">
        <strong className="truncate" title={name}>{name}</strong>
        <span className="shrink-0 text-xs text-stone-600" title="伏せ札の枚数">{cards.length}枚</span>
        <Sets numbers={state.collectedSets[pid]} />
      </div>
      <div className="nana-fan">
        {cards.length === 0 && <span className="text-xs text-stone-500">伏せ札なし</span>}
        {cards.map(({ id }, i) => {
          const edge = i === 0 ? "min" : i === cards.length - 1 ? "max" : null;
          // 扇の両端を手前に出す。伏せ札が多いほど中央を深く重ねる。
          const offset = cards.length === 1 ? 0 : (i * 2) / (cards.length - 1) - 1;
          const style = { transform: `translateY(${offset ** 2 * 4}px) rotate(${offset * 8}deg)` };
          const back = (
            <PlayingCard
              faceDown
              backColor="var(--nana-back)"
              style={{ width: "100%", height: "100%", borderRadius: 6, backgroundSize: "14px 14px", backgroundPosition: "0 0, 7px 7px" }}
            />
          );
          return edge ? (
            <button
              key={id}
              className="nana-end"
              style={style}
              aria-label={actionName(name, edge)}
              disabled={!isMyTurn || !!state.pendingResult}
              onClick={() => onFlip(edge)}
            >
              {back}
              <span className="nana-tag">{edge.toUpperCase()}</span>
            </button>
          ) : (
            <div key={id} className="nana-middle" aria-hidden="true" style={style}>{back}</div>
          );
        })}
      </div>
    </div>
  );
}
