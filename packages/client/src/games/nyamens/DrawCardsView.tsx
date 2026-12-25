import type { NyaCard } from "@bodobako/shared";
import { useEffect, useState } from "react";
import { GameDialog } from "../../components/ui/GameDialog";
import { useRoom } from "../../context/RoomContext";
import { CardRow, Die, Part } from "./CardButton";
import { eventInfo, nameOf, type TableProps } from "./nyaUtils";
import { EventBadge } from "./WorkshopArt";

interface NoticeProps {
  card: NyaCard;
  drawer: string;
  acknowledge?: TableProps["onMove"];
}

function DrawNotice({ card, drawer, acknowledge }: NoticeProps) {
  const { isSessionCurrent } = useRoom();
  const [closed, setClosed] = useState(false);
  const close = () => setClosed(true);

  useEffect(() => {
    if (closed) return;
    const timer = setTimeout(() => setClosed(true), 2000);
    return () => clearTimeout(timer);
  }, [closed]);

  // 通信再開時は自分用の局面が復元されるまで待つ。同じ確認待ちなら新しい接続で1度だけ送る。
  useEffect(() => {
    if (closed && acknowledge && isSessionCurrent()) acknowledge({ type: "draw-card" });
  }, [closed, acknowledge, isSessionCurrent]);

  if (closed) return null;
  return (
    <GameDialog title={typeof card === "number" ? "カードを引きました！" : drawer + "がイベントを引きました"} onClose={close}>
      <div className="nya-notice">
        {typeof card === "number" ? <Part card={card} /> : (
          <>
            <EventBadge event={card} />
            <p><b>{eventInfo[card].title}</b>{eventInfo[card].text}</p>
          </>
        )}
      </div>
      <button className="nya-primary mt-3" onClick={close}>閉じる</button>
    </GameDialog>
  );
}

export function DrawCardsView({ state, myId, players, onMove }: TableProps) {
  const { isSessionCurrent } = useRoom();
  const { drawQueue, drawPileCount, drawnCard, myHand, handSize, lastDrawer, diceResult } = state;
  const current = drawQueue[0];
  const mine = current === myId;
  const lastMine = lastDrawer === myId;
  const special = diceResult === 1 || diceResult === 6;
  useEffect(() => {
    if (!mine || drawPileCount) return;
    // 旧形式で山札切れのまま補充待ちになっていた席を進める。
    const timer = setTimeout(() => {
      if (isSessionCurrent()) onMove({ type: "draw-card" });
    }, 300);
    return () => clearTimeout(timer);
  }, [mine, drawPileCount, onMove, isSessionCurrent]);

  return (
    <>
      <div className="nya-task" role="status">
        {special && <Die value={diceResult} />}
        <div>
          <h3>手札補充フェーズ</h3>
          <p>{!current ? "最後のカードを確認中" : !drawPileCount ? "山札が空です" :
            mine ? "あと " + Math.max(1, handSize - myHand.length) + "枚 引いてください" :
              nameOf(players, current) + "が山札を引いています"}</p>
        </div>
      </div>
      <CardRow cards={myHand} />
      <div className="nya-controls">
        {mine && drawPileCount > 0 ? (
          <button className="nya-primary" onClick={() => onMove({ type: "draw-card" })}>1枚引く</button>
        ) : <p>自分の手札　{myHand.length}枚</p>}
      </div>
      {/* 補充の最後だけ、閉じたことを伝える。同じイベントが連続しても新しい1枚として扱う。 */}
      {drawnCard !== null && (
        <DrawNotice key={drawPileCount} card={drawnCard}
          drawer={lastMine ? "あなた" : nameOf(players, lastDrawer)}
          acknowledge={!current && lastMine ? onMove : undefined} />
      )}
    </>
  );
}
