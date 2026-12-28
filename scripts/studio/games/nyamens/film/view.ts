import { strict as assert } from "node:assert";
import { canPlaceOnDown, canPlaceOnUp } from "../../../../../packages/shared/src/games/nyamens/logic.js";
import { isPiece, type Piece } from "../../../core/film/cast.js";
import { duty, game, lane, needed, valid, type State } from "../game.js";
import type { Replay } from "../replay.js";
import type { Shot } from "./script.js";

const lessons = ["numbers","up","down","blocked","save","stuck","keep","freed","compare","pool",
  "flow","dice","share","repair","special","box","extra","events","wolf","messages","vote"] as const;
export type Destination = keyof typeof lane;
export interface ViewShot {
  lesson?: typeof lessons[number];
  // 提案の矢印。置き先の可否はその場の手札・盤面から別に計算する。
  target?: Destination;
  // 比較の基点を決める。手の直前からなら省略できる。
  since?: number;
  // 観戦用の内訳を見せた後、卓の人の目線に戻す。
  concealed?: boolean;
  // 相談１巡分を同じ画面で扱う。各自の発言の連続した原文だけを使う。
  remarks?: {id:Piece; quote:string}[];
  // 投票する前の公開発言。票や本人の胸の内とは区別する。
  accusations?: {id:Piece; suspect:Piece; quote:string}[];
  // 補足や強調は声がそこへ来てから出す。０は最初の字幕。
  cue?: number;
  // 同じ人が、同じ枚数で別の１枚を混ぜた場合。配置手順は alternate で指定。
  replacement?: number;
}

export const routes = (track:State["track"], n:number) => ({
  up:canPlaceOnUp(n,track),recycle:track.recycleBox===null,down:canPlaceOnDown(n,track),
});
export function held(s:State,n:number){
  return s.playerOrder.find(id=>s.hands[id].includes(n)) as Piece|undefined;
}
export function offered(s:State,n:number){
  return s.playerOrder.find(id=>s.selectedCards[id]?.includes(n)) as Piece|undefined;
}

// イベント、交換、回収を「山札から引いた数字」の証拠に混ぜない。
export function drawnNumbers(r:Replay, position:number, id:Piece) {
  return r.rounds.slice(0,position).flatMap((row,i)=>{
    const step=row.steps[0], n=r.positions[i+1].drawnCard;
    return step?.move.type==="draw-card" && step.playerId===id && typeof n==="number" &&
      r.positions[i].drawPile.length>r.positions[i+1].drawPile.length ? [n] : [];
  });
}

// 同じ公開札１枚を左右それぞれに置く。後の補充・抽選を使わない。
export function branches(s:State) {
  assert(s.phase==="repair" && s.revealedCards?.length===1,"公開された１枚を置く直前に限ります");
  const card=s.revealedCards[0];
  return (["up","down"] as const).map(destination=>{
    const move=valid(s,duty(s),{type:"place-card",card,destination});
    assert(move,"左右の両方に置ける必要があります");
    return game.applyMove(s,move,duty(s));
  });
}

// サイコロを振る前の局面に限り、箱を空ける２通りの効果をゲーム本体で確認する。
// 固定の出目は説明用。対戦の乱数や実際の次の手には触れない。
export function boxOutcomes(s:State) {
  const id=duty(s), box=s.track.recycleBox;
  const move=valid(s,id,{type:"roll-dice"});
  assert(move && box!==null,"当番がサイコロを振る直前で、箱に札がある局面を指定してください");
  return ([1,6] as const).map(value=>{
    const next=game.applyMove(s,move,id,{random:()=>(value-.5)/6,now:()=>0});
    assert(next.diceResult===value && next.track.recycleBox===null);
    assert(next.burnedCards.includes(box)===(value===1) && next.hands[id].includes(box)===(value===6));
    return next;
  });
}

// 順番は配置の可否に影響しないため並べ替えを固定する。補充やサイコロには進めない。
export function substitute(s:State, n:number, alt:number, expected?:Piece){
  const id=offered(s,n);
  assert(s.phase==="card-selection"&&id&&(!expected||id===expected),"その人が出した札ではありません");
  assert(held(s,alt)===id&&!offered(s,alt),"提出していない同じ人の手札を指定してください");
  const select=valid(s,id,{type:"select-cards",cards:s.selectedCards[id].map(v=>v===n?alt:v)});
  assert(select,"差し替えできない札です");
  const changed=game.applyMove(s,select,id), owner=duty(s);
  const play=valid(changed,owner,{type:"confirm-submission"});
  assert(play,"その総数では確定できません");
  const opened=game.applyMove(changed,play,owner,{random:()=>.999999,now:()=>0});
  const check=Object.values(s.selectedCards).flat().map(v=>v===n?alt:v);
  assert.deepEqual([...(opened.revealedCards??[])].sort((a,b)=>a-b),check.sort((a,b)=>a-b));
  return opened;
}

// 箱で救える場合と両列から締め出された事実を分ける。未使用の数字は公開情報だけで決まる。
export function impact(from:State, to:State){
  const spent=new Set([...to.track.up,...to.track.down,...to.burnedCards,to.track.recycleBox]);
  const lost:number[]=[], tight:number[]=[], restored:number[]=[], blocked:number[]=[];
  for(let n=1;n<=30;n++){
    if(spent.has(n))continue;
    const a=routes(from.track,n), b=routes(to.track,n);
    const old=Number(a.up)+Number(a.down), now=Number(b.up)+Number(b.down);
    if(!now)blocked.push(n);
    if(now>old)restored.push(n);
    if(now<old)(now? tight : lost).push(n);
  }
  return {lost,tight,restored,blocked};
}

export function checkView(r:Replay, s:Shot, state:State) {
  if(s.scene==="lesson"){
    assert(s.lesson && lessons.includes(s.lesson) && !s.source,"ルールの図解と実戦を区別してください");
    if(s.lesson==="flow" || s.lesson==="share" || s.lesson==="repair" || s.lesson==="special"){
      assert(s.turn===0,"出目３の例と実戦を分けてください");
      const parts=s.lesson==="share" || s.lesson==="repair"?3:2;
      assert(s.text.split("|").length===parts,"図の切り替えに合わせて字幕を"+parts+"つに分けてください");
    }
    if(s.lesson==="events" && s.show==="rule")
      assert(s.text.split("|").length>=(s.cue??0)+3,"オオカミ、シロクマ、チューニングの字幕を分けてください");
    if(s.lesson==="up" && s.show==="rule")
      assert(s.cue===2 && s.text.split("|").length===3,"箱の位置、アップの条件、置き方の例を順に説明してください");
    if(s.lesson==="box" && s.show==="rule"){
      assert(s.text.split("|").length>=(s.cue??0)+2,"１と６の説明は別の字幕にします");
      assert(state===r.positions[s.turn]);
      if(s.turn>0)boxOutcomes(state);
    }
    if(s.lesson==="keep"||s.lesson==="freed")assert(s.turn===0,"手札の16は配置例だけに使います");
    if(s.lesson==="extra")assert(state.phase==="dice-roll" && state.track.recycleBox===null && state.drawPile.length,
      "箱が空で山札がある手番の、サイコロを振る前を指定してください");
  }else assert(s.lesson===undefined);
  if(s.target)assert(s.target in lane);
  if(s.cue!==undefined)assert(Number.isInteger(s.cue)&&s.cue>=0&&s.cue<s.text.split("|").length,"字幕の番号を確認してください");
  if(s.scene==="lineup"){
    assert(state.phase!=="finished" && !s.source);
    if(s.show==="counts")assert(s.concealed,"人数だけを伝える間は、各席の役職を伏せてください");
  }
  if(s.scene==="spread") {
    assert((s.target==="up"||s.target==="down") && state.revealedCards && state.revealedCards.length>=2);
    assert(!s.feature||state.revealedCards.includes(s.feature));
  }
  if(s.scene==="history"){
    const id=s.focus??s.speaker;
    assert(id && isPiece(id) && (!s.speaker || id===s.speaker) && !s.concealed);
    const cards=drawnNumbers(r,s.position??(s.source?s.turn-1:s.turn),id);
    assert(cards.length>0 && (!s.feature || r.positions[0].hands[id].includes(s.feature) || cards.includes(s.feature)));
  }
  if(s.scene==="fork"){
    assert(s.focus && !s.source && s.cards?.length===2 && s.cards[0]!==s.cards[1]);
    assert(s.cards.every(n=>held(state,n)===s.focus));
    branches(state);
  }
  if(s.scene==="accusations"){
    assert(r.rounds[s.turn-1].stage==="debate" && !s.source && s.accusations?.length===r.ids.length);
    assert(new Set(s.accusations.map(a=>a.id)).size===r.ids.length);
    for(const {id,suspect,quote} of s.accusations){
      const answer=r.rounds[s.turn-1].replies.find(a=>a.id===id);
      assert(id!==suspect && isPiece(suspect) && quote.length<=18 && quote.includes(r.names[suspect]) &&
        answer?.publicSpeech?.includes(quote),"疑った相手を名指しした公開発言を指定してください");
    }
  }
  if(s.scene==="intent"){
    const id=s.focus??s.speaker;
    assert(id && isPiece(id) && (!s.speaker || s.speaker===id),"注目した席と話者を確認してください");
    if(s.feature!==undefined)assert(state.hands[id].includes(s.feature),"強調する札を持っていません");
    if(s.cards)assert(s.cards.every(n=>state.hands[id].includes(n)),"表示した札を持っていません");
  }
  if(s.scene==="submit"||s.scene==="mix"){
    assert(state.phase==="card-selection"&&Object.keys(state.selectedCards).length);
    if(s.scene==="mix")assert(Object.values(state.selectedCards).flat().length===needed(state),"まだ枚数が合いません");
    if(s.feature)assert(!s.concealed&&s.scene==="submit"&&offered(state,s.feature),"伏せた札・出していない札です");
  }
  if(s.scene==="eventChoice"){
    const move=r.rounds[s.turn-1].steps[0]?.move;
    assert(!s.source&&state===r.positions[s.turn-1],"交換・抽選の直前を表示してください");
    assert(move?.type==="tuning-swap"||move?.type==="shirokuma-target");
    if(s.feature)assert(move.type==="tuning-swap"&&state.hands[duty(state)].includes(s.feature));
  }
  if(s.scene==="draw"){
    const step=r.rounds[s.turn-1].steps[0];
    assert(step?.move.type==="draw-card"&&state.lastDrawer===step.playerId&&state.drawnCard!=null &&
      r.positions[s.turn-1].drawPile.length===state.drawPile.length+1,"実際のドローを指定してください");
    assert(!s.source&&state===r.positions[s.turn]);
  }
  if(s.scene==="route"){
    const n=s.feature;
    assert(n&&(state.revealedCards?.includes(n)||held(state,n)),"手札か公開札を指定してください");
    if(s.focus)assert(held(state,n)===s.focus);
    if(s.concealed)assert(state.revealedCards?.includes(n),"卓に見えていない札です");
  }
  if(s.scene==="choice"){
    assert(!s.source&&s.feature&&s.replacement&&s.alternate&&s.end&&s.end>=s.turn&&s.focus);
    assert(r.rounds[s.turn-1].steps[0]?.move.type==="confirm-submission" && state.revealedCards &&
      state.revealedCards.includes(s.feature));
    for(let j=s.turn;j<s.end;j++)assert(r.rounds[j]?.phase==="repair","同じ公開札の配置までを指定してください");
    assert(r.positions[s.end].phase!=="repair");
    if(s.cards) {
      assert(s.cards.length===1 && (s.target==="up"||s.target==="down"),"比較する札１枚と列を指定してください");
      const n=s.cards[0];
      assert(![...state.track.up,...state.track.down,state.track.recycleBox,...state.burnedCards,
        ...state.revealedCards,s.replacement].includes(n),"どちらの案でも未使用の数字だけを比較します");
    }
  }else assert(s.replacement===undefined);
  if(s.scene==="impact"){
    const start=s.since??s.turn-1;
    assert(!s.source&&state===r.positions[s.turn]&&start>=0&&start<s.turn);
    const change=impact(r.positions[start],state);
    for(let t=start+1;t<=s.turn;t++) {
      const move=r.rounds[t-1].steps[0]?.move;
      assert(move?.type==="place-card"||move?.type==="tuning-swap","連続した配置か交換を比較してください");
    }
    if(s.feature)assert(Object.values(change).some(list=>list.includes(s.feature!)),"この札の置き先は変わりません");
    if(s.target)assert(s.target!=="recycle"&&r.positions[start].track[s.target].at(-1)!==state.track[s.target].at(-1));
  }
  if(s.scene==="suspects"){
    const before=r.positions[s.turn-1];
    assert(s.feature&&state.revealedCards?.includes(s.feature)&&offered(before,s.feature));
    assert(r.rounds[s.turn-1].steps[0]?.move.type==="confirm-submission" && state===r.positions[s.turn]);
  }
  if(s.scene==="duo"){
    const a=s.remarks;
    assert(a&&a.length===2&&a[0].id!==a[1].id);
    assert(!s.speaker||s.source==="publicSpeech"&&a.some(q=>q.id===s.speaker));
    for(const {id,quote} of a){
      const reply=r.rounds[s.turn-1].replies.find(p=>p.id===id);
      assert(isPiece(id)&&quote.trim()&&quote.length<=28&&reply?.publicSpeech?.includes(quote),"同じ相談での原文を指定してください");
    }
  }
  if(s.scene==="swap")assert(duty(r.positions[s.turn-1])===r.rounds[s.turn-1].steps[0].playerId);
}
