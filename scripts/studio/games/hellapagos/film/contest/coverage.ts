import { strict as assert } from "node:assert";
import { atSeat, dailyTurns, decisionAt } from "../../decisions.js";
import type { Replay } from "../../replay.js";
import type { Clip } from "../script.js";
import { colorTable, fps } from "../script.js";
import { receipts, revealedVotes } from "./conflict.js";
import { contrast } from "./evidence.js";

// 編集時の省略を検査。対局が済んだ後にだけ実行する。台詞や選択をモデルに送り返さない。
export function contestCoverage(replay: Replay, clips: Clip[]) {
  assert(colorTable(replay.ids));
  const days=dailyTurns(replay);
  const cast=Object.fromEntries(replay.ids.map(id=>[id,{
    actions:0, shown:0, publicLines:0, privateLines:0, interview:0, salon:0, newCards:0, cardPlays:0,
  }]));
  const moves=new Set<number>();
  const shownDays=new Set<number>(),hands=new Set<number>();
  const beforeVotes=new Set<number>(),countedVotes=new Set<string>(),shownVotes=new Set<string>();
  const losses=new Set<number>(),shownLosses=new Set<number>();
  const cards=new Set<number>(),trades=new Set<number>(),shownCards=new Set<number>();
  const distribution=new Set<number>(),shownDistribution=new Set<number>();
  for(const [event,e] of replay.timeline.entries()) {
    if(!e.id||!e.move)continue;
    const p=replay.positions[e.position].state,prev=replay.positions[e.position-1].state;
    const vote=p.board.ballot;
    if(vote){
      beforeVotes.add(p.board.round);
      for(const r of revealedVotes(p.board))countedVotes.add(p.board.round+"/"+r.from);
    }
    if(p.board.seats.some((s,i)=>s.death&&!prev.board.seats[i].death)){
      losses.add(event);
      if(receipts(replay,event).length)distribution.add(event);
    }
    if(e.move.type==="act"){
      const a=decisionAt(replay,event);
      cast[e.id].actions++;
      if(a.card)cast[e.id].newCards++;
    }
    if(e.move.type==="use"){
      cast[e.id].cardPlays++;
      cards.add(event);
    }
    if(["give","accept","dismiss","trade"].includes(e.move.type))trades.add(event);
  }
  for(const [index,c] of clips.entries()){
    const e=replay.timeline[c.event],b=replay.positions[e.position].state.board;
    if(c.scene==="compare"||c.statement)contrast(replay,c);
    if(c.source&&e.id) {
      const s=cast[e.id];
      if(c.source==="review")s.interview++;
      else if(e.stage==="salon")s.salon++;
      else if(c.source==="privateComment")s.privateLines++;
      else s.publicLines++;
    }
    if(c.scene==="day"){
      assert.equal(b.skies.length,b.day,"天候の確定前です "+index);
      shownDays.add(b.day);
    }
    if(c.scene==="inventory")hands.add(b.day);
    if(c.scene==="card"||c.scene==="shoot"){
      assert(cards.has(c.event)&&e.move?.type==="use","カードの使用記録がありません "+index);
      assert.equal(e.move.mode==="shoot",c.scene==="shoot","射撃の操作を確認してください "+index);
      shownCards.add(c.event);
    }
    if(c.scene==="exchange"){
      assert(trades.has(c.event),"受け渡しの記録がありません "+index);
      shownCards.add(c.event);
    }
    if(c.scene==="spoils"){
      assert(receipts(replay,c.event).length,"手札の移動がありません "+index);
      if(distribution.has(c.event))shownDistribution.add(c.event);
    }
    if(c.scene==="action"||c.scene==="roll"){
      const a=decisionAt(replay,c.event);
      assert.equal(a.id,c.focus??e.id,"手番と画面の不一致 "+index);
      if(!moves.has(c.event))cast[a.id].shown++;
      moves.add(c.event);
    }
    if(c.scene==="vote"){
      assert(b.ballot,"投票中の盤面を指定してください "+index);
      for(const v of revealedVotes(b))shownVotes.add(b.round+"/"+v.from);
    }
    if(c.scene==="exit"){
      assert(losses.has(c.event),"脱落の瞬間と一致しません "+index);
      shownLosses.add(c.event);
    }
  }
  const daily=days.map(day=>{
    const seats=Object.fromEntries(replay.ids.map((id,i)=>{
      const opening=atSeat(replay,replay.timeline[day.start].position,id);
      const events=day.turns[i];
      const missing=events.filter(e=>!moves.has(e));
      const appearances=events.map(event=>{
        const c=clips.find(c=>c.event===event&&(c.scene==="roll"||c.scene==="action"));
        return {event,second:c?c.start/fps:null,secondsOnScreen:c?c.frames/fps:null};
      });
      return [id,{start:opening.status,hand:opening.cards.length,turns:appearances,missing}];
    }));
    return {day:day.day,weather:shownDays.has(day.day),hands:hands.has(day.day),seats};
  });
  const missingActions=daily.flatMap(d=>Object.values(d.seats).flatMap(s=>s.missing));
  const summary={
    days:days.length, daysShown:shownDays.size, inventoryDays:hands.size, actions:Object.values(cast).reduce((n,s)=>n+s.actions,0),
    shown:moves.size, missingActions, missingDays:daily.filter(d=>!d.hands||!d.weather).map(d=>d.day),
    ballots:beforeVotes.size, ballotsRevealed:countedVotes.size, ballotsShown:shownVotes.size,
    cardMoves:cards.size, transferMoves:trades.size, cardAndTransferMovesShown:shownCards.size,
    missingCards:[...cards].filter(n=>!shownCards.has(n)), missingTransfers:[...trades].filter(n=>!shownCards.has(n)),
    inheritance:distribution.size, missingDistributions:[...distribution].filter(n=>!shownDistribution.has(n)),
    missingVotes:[...countedVotes].filter(v=>!shownVotes.has(v)), omittedExits:[...losses].filter(e=>!shownLosses.has(e)),
  };
  return {summary,cast,daily};
}
