import { nyaMensDefinition, type NyaMensPlayerView, type Player } from "@bodobako/shared";
import { Dice5, Sword, Wrench } from "lucide-react";
import { useState } from "react";
import { GameResultCard } from "../../components/GameResultCard";
import { GameResultOverlay } from "../../components/GameResultOverlay";
import { useRoom } from "../../context/RoomContext";
import { CardRow, Die } from "./CardButton";
import { Crew, RoleReveal } from "./Crew";
import { DrawCardsView } from "./DrawCardsView";
import { canSwap, eventInfo, fits, nameOf, type Destination, type Lane, type TableProps } from "./nyaUtils";
import { PlayerHandArea } from "./PlayerHandArea";
import { RepairArea } from "./RepairArea";
import { TuningView } from "./TuningView";
import { VoteView } from "./VoteView";
import { EventBadge, WorkshopCat } from "./WorkshopArt";
import "./styles.css";

function Roll({ state, myId, players, onMove }: TableProps) {
  const duty = state.playerOrder[state.repairDutyIndex];
  const mine = myId === duty;
  return (
    <>
      <div className="nya-task">
        <Die value={state.diceResult} key={duty} />
        <div>
          <h3>{mine ? "あなたが修理当番です" : nameOf(players, duty) + " がサイコロを振っています"}</h3>
          <p>{state.diceResult === 1 ? "前の出目 1　箱の札を焼却" : state.diceResult === 6 ? "前の出目 6　箱の札を回収" : "出目で提出枚数が決まります"}</p>
        </div>
      </div>
      <CardRow cards={state.myHand} />
      <div className="nya-controls">
        {mine ? (
          <button className="nya-primary" onClick={() => onMove({ type: "roll-dice" })}>
            <Dice5 size={19} />サイコロを振る
          </button>
        ) : <p>自分の手札　{state.myHand.length}枚</p>}
      </div>
    </>
  );
}

function Workbench(props: TableProps) {
  const { state, myId, players, onMove } = props;
  const { phase, playerOrder, repairDutyIndex, myHand, track } = state;
  const duty = playerOrder[repairDutyIndex];
  const mine = duty === myId;
  const [card, setCard] = useState<number | null>(null);
  const [lane, setLane] = useState<Lane | null>(null);
  const placing = mine && phase === "repair" && card !== null && !!state.revealedCards?.includes(card);
  const swapping = mine && phase === "event-tuning";
  const drawing = phase === "draw-cards" && state.drawQueue[0] === myId && state.drawPileCount > 0;
  const enabled = (dest: Destination) => swapping
    ? dest !== "recycle" && myHand.some(c => canSwap(track, dest, c))
    : placing && fits(track, dest, card);

  function choose(dest: Destination) {
    if (!enabled(dest)) return;
    if (swapping && dest !== "recycle") setLane(dest === lane ? null : dest);
    if (placing) {
      onMove({ type: "place-card", card, destination: dest });
      setCard(null);
    }
  }

  function task() {
    switch (phase) {
      case "dice-roll": return <Roll {...props} />;
      case "card-selection": return <PlayerHandArea {...props} />;
      case "repair": return (
        <>
          <div className="nya-task">
            <Wrench size={28} />
            <div>
              <h3>{mine ? "公開カード" : nameOf(players, duty) + " が修理中…"}</h3>
              {mine && <p>{placing ? card + " を置く場所を選択" : "札を選ぶと置ける場所が光ります"}</p>}
            </div>
          </div>
          <CardRow label="公開カード" cards={state.revealedCards ?? []}
            selected={placing ? [card] : []} onPick={mine ? c => setCard(c === card ? null : c) : undefined} />
          <div className="nya-pocket">
            自分の手札
            <CardRow cards={myHand} />
          </div>
        </>
      );
      case "draw-cards": return <DrawCardsView {...props} />;
      case "vote": return <VoteView {...props} />;
      case "event-shirokuma":
      case "event-tuning": {
        if (mine) return swapping ? <TuningView key={lane} lane={lane} {...props} /> : <VoteView {...props} />;
        const event = phase === "event-tuning" ? "tuning" : "shirokuma";
        return (
          <>
            <div className="nya-task">
              <EventBadge event={event} />
              <div><h3>{eventInfo[event].title}</h3><p>{eventInfo[event].text}</p></div>
            </div>
            <CardRow cards={myHand} />
            <p>{nameOf(players,duty)}が選んでいます</p>
          </>
        );
      }
    }
  }

  return (
    <>
      <RepairArea state={state} onChoose={choose} enabled={enabled} choice={lane} placing={placing}
        onDraw={drawing ? () => onMove({ type: "draw-card" }) : undefined} />
      <section className="nya-station">
        <WorkshopCat />
        {task()}
      </section>
    </>
  );
}

const reasons = {
  "repair-complete": "修理完了！",
  "correct-arrest": "アサシンを逮捕しました",
  "no-assassin": "アサシンはおらず、逮捕者もいません",
  "wrong-arrest": "隊員を逮捕してしまいました",
  "missed-assassin": "アサシンは逃げ切りました",
};

function Report({ state, players }: { state: NyaMensPlayerView; players: Player[] }) {
  return (
    <section className="nya-report">
      <h3>{state.votes ? "投票結果 / 役職" : "みんなの役職"}</h3>
      {state.playerOrder.map(id => {
        const spy = state.revealedRoles?.[id] === "assassin";
        const vote = state.votes?.[id];
        const target = vote === "none" ? "無投票" : nameOf(players, vote);
        const name = nameOf(players, id);
        return (
          <div key={id}>
            <b className="truncate" title={name}>{name}</b>
            {vote && <span className="truncate" title={target}>→ {target}</span>}
            <strong data-spy={spy}>{spy ? <><Sword size={16} />アサシン</> : <><Wrench size={16} />ニャーメンズ</>}</strong>
          </div>
        );
      })}
    </section>
  );
}

export function NyaMensBoard() {
  const { gameState, sendMove, playerId, room, startGame, leaveRoom, gameResult, resultPlayers, rematchRequests, requestRematch } = useRoom();
  if (gameState?.gameId !== "nyamens" || !playerId || !room) return null;
  const { state } = gameState;
  if (gameResult && !state.result) return <GameResultOverlay />;

  const players = resultPlayers ?? room.players;
  const props = { state, players, myId: playerId, onMove: sendMove };
  const result = state.result;
  const winner = result?.winner === "nyamens" ? "ニャーメンズ" : "アサシン";

  return (
    <div className="nya-shop">
      {gameResult && result ? (
        <div className="nya-results">
          <div className="nya-outcome">
            <WorkshopCat role={result.winner} />
            <h3>{winner}の勝利！</h3>
            <p>{reasons[result.reason]}</p>
            <GameResultCard
              result={state.myRole === result.winner ? "win" : "lose"} winnerName={winner}
              isHost={playerId === room.hostId} playerId={playerId} resultPlayers={players}
              minPlayers={nyaMensDefinition.minPlayers} onRematch={startGame} onLeave={leaveRoom}
              rematchRequests={rematchRequests} onRematchRequest={requestRematch} />
          </div>
          <Report state={state} players={players} />
        </div>
      ) : state.phase === "role-reveal" ? (
        <RoleReveal {...props} />
      ) : (
        <div className="nya-play" data-phase={state.phase} data-duty={state.playerOrder[state.repairDutyIndex] === playerId}>
          <Crew {...props} />
          {/* 同種の連続イベントでも、直前の札や指名を次へ持ち越さない。 */}
          <Workbench key={state.phase + "-" + state.eventQueue.length} {...props} />
        </div>
      )}
    </div>
  );
}
