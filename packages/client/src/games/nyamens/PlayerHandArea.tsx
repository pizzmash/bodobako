import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { CardRow, Die } from "./CardButton";
import { type TableProps } from "./nyaUtils";
import { EventBadge } from "./WorkshopArt";

export function PlayerHandArea({ state, myId, onMove }: TableProps) {
  const { myHand, mySelectedCards, otherSelectedCounts, playerOrder, okamiActive } = state;
  const duty = playerOrder[state.repairDutyIndex] === myId;
  const totalHand = myHand.length + Object.values(state.otherHandCounts).reduce((a,b) => a + b, 0);
  const required = okamiActive ? playerOrder.length : Math.min(state.diceResult ?? 0, totalHand);

  // 返信を待たずに2枚目を選んでも、直前に送った集合に対して追加・解除する。
  const [pending, setPending] = useState<number[] | null>(null);
  const selected = pending ?? mySelectedCards;
  const count = state.totalSelectedCount - mySelectedCards.length + selected.length;
  const confirmed = pending === null || (pending.length === mySelectedCards.length && pending.every(c => mySelectedCards.includes(c)));
  useEffect(() => {
    if (!pending) return;
    if (confirmed) {
      setPending(null);
      return;
    }
    // 通信が切れた場合は受信済みの表示に戻す。
    const timeout = setTimeout(() => setPending(null), 3000);
    return () => clearTimeout(timeout);
  }, [pending, confirmed]);

  // 旧版で提出できないまま保存された局面のみ。新しい対戦では選択前に判定される。
  if (okamiActive && (!myHand.length || Object.values(state.otherHandCounts).includes(0))) {
    return (
      <>
        <p role="status">オオカミで全員分の札を集められません。修理当番が結果を確認します。</p>
        {duty && (
          <button className="nya-primary" onClick={() => onMove({ type: "confirm-submission" })}>
            修理結果を確認
          </button>
        )}
      </>
    );
  }

  function toggle(card: number) {
    const cards = selected.includes(card) ? selected.filter(c => c !== card) : okamiActive ? [card] : [...selected, card];
    setPending(cards);
    onMove({ type: "select-cards", cards });
  }

  const ready = confirmed && count === required &&
    (!okamiActive || (selected.length === 1 && Object.values(otherSelectedCounts).every(n => n === 1)));

  return (
    <>
      <div className="nya-task" role="status">
        {okamiActive ? <EventBadge event="okami" /> : <Die value={state.diceResult} />}
        <div>
          <h3>{okamiActive ? "オオカミ　1人1枚" : "みんなで" + required + "枚選ぼう"}</h3>
          <p>必要: {required}枚 / 全体選択: {count}枚</p>
        </div>
      </div>
      <CardRow cards={myHand} selected={selected} onPick={toggle} />
      <div className="nya-controls">
        <p data-warning={count > required}>
          {count > required ? "全体で" + (count - required) + "枚多く選んでいます" :
            count < required ? "あと" + (required - count) + "枚" :
            !confirmed ? "送信中…" : duty ? "枚数がそろいました" : "当番が確定するまで変更できます"}
        </p>
        {duty && (
          <button className="nya-primary" disabled={!ready} onClick={() => onMove({ type: "confirm-submission" })}>
            <Check size={19} />修理を確定する
          </button>
        )}
      </div>
    </>
  );
}
