import type { AiueBattleState, Player } from "@bodobako/shared";
import type { ReactNode } from "react";
import { useResolvedPlayerColors } from "../../hooks/useResolvedPlayerColors";
import { PLAYER_COLORS } from "../../lib/color";
import { charIndex, KanaBoard } from "./KanaBoard";
import { AnswerName, PlayerSheet } from "./PlayerSheet";
import { DeskHeader, PencilPal } from "./Stationery";

interface BattleProps {
  state: AiueBattleState;
  playerId: string;
  players: Player[];
  onAttack: (index: number) => void;
  resultCard: ReactNode;
  ranking?: string[] | null;
}

export function BattleBoard({ state, playerId, players, onAttack, resultCard, ranking }: BattleProps) {
  const resolveColor = useResolvedPlayerColors(players);
  const current = state.playerIds[state.currentPlayerIndex];
  const mine = current === playerId;
  const finished = !!resultCard || state.finished;
  const nameOf = (id: string | null) => id === playerId ? "あなた" : players.find(p => p.id === id)?.name ?? "?";
  return (
    <div className={finished ? "ab-results" : "ab-play"}>
      <DeskHeader topic={state.topic} finished={finished} battle />
      <section aria-label="みんなの回答" className="ab-paper">
        {state.playerIds.map((id, index) => {
          const name = nameOf(id);
          // 同時脱落した攻撃者も勝者になり得るので、終局時は確定順位を優先する。
          const rank = (ranking?.indexOf(id) ?? -1) + 1;
          const eliminated = !finished && state.eliminatedPlayers.includes(id);
          return (
            <div key={id} className="ab-player" role="group" aria-label={name + "の回答"}
              aria-current={!finished && current === id} data-winner={rank === 1} data-out={eliminated}>
              <span className="ab-name" title={name}>
                <AnswerName name={name} color={resolveColor(id, PLAYER_COLORS[index])} />
                {rank > 0 ? <small>{rank}位</small> : eliminated && <small>脱落</small>}
              </span>
              <PlayerSheet state={state} playerId={id} isMe={id === playerId} highlightLast />
            </div>
          );
        })}
      </section>
      {finished ? resultCard : (
        <>
          <div role="status" className="ab-status" data-mine={mine}>
            <PencilPal />
            <strong>{mine
              ? state.attackCount ? "もう一度攻撃！" : "あなたの番です！"
              : <><span className="truncate">{nameOf(current)}</span>{state.attackCount ? "が再攻撃" : "の番"}</>}
            </strong>
            {state.lastAttackChar ? (
              <span className="ab-last" key={state.lastAttackChar}>
                <span className="truncate">{nameOf(state.lastAttackPlayerId)}</span>
                <b>「{state.lastAttackChar}」</b>
                <b className={state.lastAttackHit ? "ab-success" : ""}>{state.lastAttackHit ? "ヒット！" : "ミス"}</b>
              </span>
            ) : (
              <span className="ab-last">{mine ? "攻撃する文字を選択" : "相手の攻撃を待っています"}</span>
            )}
            <small className="ab-legend"><i /> 下線は自分の文字</small>
          </div>
          <KanaBoard disabled={!mine} usedChars={state.usedChars} ownWord={state.words[playerId]}
            onChoose={char => onAttack(charIndex(char))} />
        </>
      )}
    </div>
  );
}
