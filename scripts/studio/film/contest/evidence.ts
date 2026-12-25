import type { HellapagosKind as Kind } from "../../../../packages/shared/src/games/hellapagos/cards.js";
import { actionNames } from "../../../../packages/shared/src/games/hellapagos/common.js";
import { atSeat, cardName, decisionAt, modeNames } from "../../decisions.js";
import type { Replay } from "../../replay.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { ja, palette, subtitleLines, type Shot } from "../script.js";
import { strip } from "./deck.js";
import { aqua, edge, floor, header, label, navy, pale, paper, pawn, plate, player, red, sun, tab, top, white } from "./skin.js";

export function weaponsAt(r: Replay, position: number) {
  const b=r.positions[position].state.board;
  return r.ids.map((id,i)=>{
    const s=atSeat(r,position,id);
    const equipped=s.gear.filter(g=>g==="gun").length;
    const quantity=(kind:Kind)=>s.cards.filter(v=>v.kind===kind).length;
    const guns=quantity("gun"),bullets=quantity("bullet"),shields=quantity("shield");
    const status=b.seats[i];
    const canBlock=s.cards.some(v=>v.modes.includes("block"));
    const state=status.death?"脱落":b.outcome?"終了":status.recoverDay?"マヒ中":s.canShoot?"撃てる":
      b.interrupt?.type==="shot"&&b.interrupt.target===i ? canBlock?"防げる":"防げない" :
      b.interrupt?"処理中":!equipped&&!guns ? bullets?"銃なし":"—" : !bullets?"弾なし":"不可";
    return {id,guns,equipped,bullets,shields,canBlock,canShoot:s.canShoot,state};
  });
}

export function armory(d: Director) {
  const {b,c,e}=d;
  header(d,b,"武器一覧");
  d.rect(0,top,W,floor-top,"#091729ee");
  d.text(c.title??"いま、誰が撃てる？",74,186,56,white,"left","Display",1088);
  d.text(c.detail??"装備した銃以外は原則非公開",1835,189,37,sun,"right","Heavy",739);
  const heads=["装備の銃","手札の銃","弾丸","トタン板"];
  const x=(i:number)=>480+274*i;
  heads.forEach((s,i)=>{
    d.item((["gun","gun","bullet","shield"] as const)[i],x(i)-75,284,67);
    d.text(s,x(i)+51,284,37,white,"center","Heavy",166);
  });
  d.text("今の状態",1653,284,38,aqua);
  weaponsAt(d.replay,e.position).forEach((row,i)=>{
    const y=373+i*99;
    const color=palette[player(row.id)].color;
    const active=row.canShoot;
    d.rect(65,y-45,1790,90,active?"#682331":i%2?"#132a40":"#101f31",13,active?red:"#28425c",3);
    pawn(d,row.id,129,y+38,83,.33,{out:row.state==="脱落",mute:true});
    d.text(ja(row.id),235,y,46,color,"center","Display");
    [row.equipped,row.guns,row.bullets,row.shields].forEach((v,j)=>{
      d.text(v,x(j),y,56, v?(j===3?aqua:sun):"#77899d","center","Digits");
    });
    const dy=19*(1-ease((d.t-i*.066)/.42));
    if(active)tab(d,1522,y+dy,265,64,row.state,sun);
    else d.text(row.state,1654,y+dy,41,row.state==="防げる"?aqua:pale);
  });
}

export function trustMatrix(d: Director) {
  const {c,e,replay}=d;
  d.rect(0,0,W,floor,"#07162cec");
  d.text(c.title??"誰が誰を信じた？",78,100,67,white,"left","Display",1032);
  d.text(c.detail??"行の人から列の人への信頼度　０〜100",1840,102,36,sun,"right","Heavy",866);
  const x=(i:number)=>577+273*i;
  for(const [i,id] of replay.ids.entries()) {
    const y=329+100*i;
    const color=palette[player(id)].color;
    pawn(d,id,x(i)-28,265,94,0,{mute:true});
    d.text(ja(id),x(i)+45,221,43,color,"center","Display");
    d.rect(85,y-45,1750,89,i%2?"#faffff0c":"#12293e",12);
    pawn(d,id,167,y+39,86,.5,{mute:true});
    d.text(ja(id),273,y,47,color,"center","Display");
    d.text("→",390,y,46,pale);
    for(const [j,other] of replay.ids.entries()) {
      const value=e.trust[id]?.[other];
      if(value!==undefined){
        const hue=value>66?aqua:value<33?red:sun;
        d.rect(x(j)-98,y-33,196,66,hue+"23",11);
        d.rect(x(j)-86,y+28,value*1.72*ease((d.t-i*.07)/.64),5,hue,2);
        d.text(value,x(j),y-4,52,white,"center","Digits");
      }else d.text(j===i?"×":"未申告",x(j),y,32,pale);
    }
  }
  d.text("各プレイヤーがこの時点までに申告した最後の値",89,804,33,pale,"left");
}

// 過去の公開発言と実際に確定した手を対にする。投票は開票した局面からのみ復元する。
export function contrast(r: Replay, c: Shot) {
  const { event, statement:s }=c;
  const e=r.timeline[event],p=e&&r.positions[e.position];
  const a=s&&r.timeline[s.event];
  if(c.scene!=="compare" || !e || !p || !s || s.event>=event || !a?.id || !s.text.trim() ||
      !a.reply?.publicSpeech?.includes(s.text)||a.stage==="salon" || c.source || (c.focus&&c.focus!==a.id))
    throw Error("過去の公開発言が必要です "+event);
  const before=r.positions[a.position].state.board;
  const id=a.id,me=r.ids.indexOf(id),b=p.state.board;
  const target=b.ballot?.revealed[me];
  const move=e.move;
  let result:string;
  if(s.fact==="hand")result=ja(id)+"の手札";
  else if(s.fact==="vote"&&target!==undefined)
    result=ja(id)+" → "+ja(r.ids[target])+(b.ballot?.double===me?" に２票":" に１票");
  else if(s.fact==="play"&&move?.type==="act"&&id===e.id){
    const played=decisionAt(r,event);
    result=actionNames[move.action]+"　"+played.outcome;
  }else if(s.fact==="play"&&move?.type==="use"&&id===e.id){
    const card=r.positions[e.position-1].state.hands[me].find(x=>x.key===move.key)!;
    const names=move.targets.map(k=>ja(r.ids[k])).join("・");
    result=cardName(card.kind)+"　"+modeNames[move.mode]+(names?" → "+names:"");
  }else if(s.fact==="play"&&move?.type==="give"&&id===e.id){
    const cards=r.positions[e.position-1].state.hands[me].filter(x=>move.keys.includes(x.key));
    result=cards.map(k=>cardName(k.kind)).join("・")+" → "+ja(r.ids[move.target]);
  }else throw Error("確定した行動か公開済みの票を指定してください "+event);
  return {id,text:s.text,day:before.day,now:b.day,result,seat:atSeat(r,e.position,id)};
}

export function comparison(d: Director) {
  const {c}=d;
  const a=contrast(d.replay,c);
  const color=palette[player(a.id)].color;
  d.rect(0,0,W,floor,"#041426dd");
  d.shape([0,0,571,0,395,floor,0,floor],color+"5a");
  pawn(d,a.id,263,656,424,.63,{mute:true});
  label(d,a.id,155,726,217,79);
  d.text(c.title??"発言と記録を比べる",621,98,68,white,"left","Display",1216,7,edge);
  tab(d,603,210,391,66,a.day+"日目　公開発言",color);
  plate(d,605,271,1230,175,paper,21);
  const lines=subtitleLines("「"+a.text+"」",20);
  lines.forEach((s,i)=>d.text(s,1222,355+(i-(lines.length-1)/2)*76,58,navy,"center","Heavy",1173));
  const caption=c.statement!.fact==="vote"?"開票":c.statement!.fact==="hand"?"持ち物":"実際の手";
  const change=25*(1-pop((d.t-.43)/.39));
  tab(d,603,528,391,66,a.now+"日目　"+caption,sun);
  d.text(a.result,1022,531+change,55,white,"left","Display",824);
  d.text(ja(a.id)+"の手札　"+a.seat.cards.length+"枚",606,614,35,pale,"left");
  strip(d,a.seat,604,721,1250,152);
}
