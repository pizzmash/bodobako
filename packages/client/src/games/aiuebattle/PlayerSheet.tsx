import { WORD_LENGTH, type AiueBattleState } from "@bodobako/shared";
import clsx from "clsx";
import { Pencil } from "lucide-react";

export function AnswerName({ name, color }: { name: string; color: string }) {
  return (
    <>
      <Pencil aria-hidden size={15} className="shrink-0" color="#3c4151" fill={color} strokeWidth={1.6} />
      <strong className="truncate">{name}</strong>
    </>
  );
}

interface PlayerSheetProps {
  state: AiueBattleState;
  playerId: string;
  isMe: boolean;
  highlightLast?: boolean;
}

/** 盤面・プレイヤー欄とも同じ7枠。相手の未公開部分は埋め文字も含めて隠す。 */
export function PlayerSheet({ state, playerId, isMe, highlightLast }: PlayerSheetProps) {
  const eliminated = !state.finished && state.eliminatedPlayers.includes(playerId);
  return (
    <div className={clsx("ab-sheet", eliminated && "grayscale")}>
      {Array.from({ length: WORD_LENGTH }, (_, i) => {
        const status = state.revealed[playerId]?.[i];
        const char = isMe || status ? state.words[playerId]?.[i] : "?";
        return (
          <span
            key={i}
            className={clsx(
              status === "end" ? "ab-end" : status && (isMe ? "ab-hit-self" : "ab-hit"),
              !status && !isMe && "ab-covered",
              char === "×" && "ab-blank",
              highlightLast && status === true && char === state.lastAttackChar && "ab-revealed",
            )}
          >
            {char}
          </span>
        );
      })}
    </div>
  );
}
