import { islandCard } from "./principles.js";
import { decisionAt } from "../../decisions.js";
import type { Replay } from "../../replay.js";
import type { Director } from "../director.js";
import { ease, W } from "../paint.js";
import { captionCues, ja, fps, palette, raftBuilders, trustChange, type Shot } from "../script.js";
import { sceneBase, aqua, edge, floor, label, navy, pawn, plate, red, sun, tab, white } from "./skin.js";
import { seatX } from "./stage.js";
import { bulletHistory } from "./shots.js";

// 本人が他の１人につけた点数。起点を初日の点数と取り違えないよう、１回の変化だけを示す。
export function confidence(d:Director){
  const {focus,replay,c}=d;
  const v=trustChange(replay,c)!;
  const a=seatX(replay.ids,focus)<seatX(replay.ids,v.target)?330:1590;
  const last=c.captionCuts && captionCues(c).at(-1);
  const change=last ? ease((d.t*fps-last.begin)/Math.min(11,last.end-last.begin)) :
    ease((d.t-c.frames/fps*.56)/.65);
  sceneBase(d);
  d.text(ja(focus)+"が"+ja(v.target)+"につけた信頼度",W/2,175,76,white,"center","Display",1133,15,edge);
  for(const [x,id] of [[a,focus],[W-a,v.target]] as const){
    pawn(d,id,x,607,416,Math.sign(W/2-x)*.8,{mute:true});
    label(d,id,x-114,692,228,84);
  }
  const x=615,w=690;
  const now=(last?Math.round(d.t*fps)>=last.begin:change>.5)?v.after:v.before;
  const bar=v.before+(v.after-v.before)*change;
  const tone=now<25?red:aqua;
  d.text(now,W/2,407,227,tone,"center","Digits",703,12,edge);
  d.rect(x,561,w,54,navy,23);
  if(bar>0)d.rect(x,561,w*bar/100,54,tone,23);
}

// 実際に誰を撃ったかは、その時点までの処理だけを参照する。
export function pledge(d:Director){
  const {c,focus,replay}=d;
  const rows=c.pledges!;
  const shots=new Set<string>();
  for(const e of replay.timeline.slice(0,c.event+1)){
    if(e.id!==focus||e.move?.type!=="use"||e.move.mode!=="shoot")continue;
    const hit=replay.positions[e.position].state.board.interrupt;
    if(hit?.type==="shot")shots.add(replay.ids[hit.target]);
  }
  const common=rows[0].spare.find(id=>rows[1].spare.includes(id));
  sceneBase(d);
  d.text(c.title??"紫の約束",W/2,175,78,white,"center","Display",1181,14,edge);
  for(const [i,row] of rows.entries()){
    const y=358+i*259;
    const tint=palette[row.to].color;
    d.rect(311,y-109,1298,218,tint+"21",26,tint,5);
    d.text(ja(row.to)+"との約束",610,y,70,tint,"center","Display",502,9,edge);
    const order=row.spare.slice().sort((a,b)=>Number(a===common)-Number(b===common));
    for(const [j,id] of order.entries()){
      const x=1030+357*j,hit=shots.has(id);
      const mark=id===common && d.t>1;
      if(mark) d.rect(x-139,y-86,278,172,"#f7cc3948",26,sun,5);
      pawn(d,id,x-49,y+76,164,.24,{mute:true,out:hit});
      d.text(ja(id),x+74,y,63,hit?red:white,"center","Display",66);
      if(hit) d.shape([x-136,y+56,x+121,y-83,x+134,y-59,x-122,y+82],red);
    }
  }
}

// サンドの共有、礼の言葉、船から引いた弾、実際に消費した弾を、同じ収録内の記録で照合する。
export function recallEvidence(r:Replay,c:Shot){
  const indices=c.recall;
  if(!indices)throw Error("回想する出来事を指定してください");
  const {share,thanks,found,shot}=indices;
  if(!(share<thanks&&thanks<found&&found<shot&&shot<=c.event))throw Error("回想の順序を確認してください");
  const a=r.timeline[share],b=r.timeline[thanks],z=r.timeline[shot];
  if(!a?.id||a.move?.type!=="use"||a.move.mode!=="share"||z?.move?.type!=="use"||z.move.mode!=="shoot")
    throw Error("共有と射撃の記録が必要です");
  const food=a.move;
  const p=r.positions[a.position-1].state;
  const k=p.hands[r.ids.indexOf(a.id)].find(v=>v.key===food.key)?.kind;
  const after=r.positions[a.position].state.board;
  const pick=decisionAt(r,found);
  const quote=b?.reply?.publicSpeech;
  if(k!=="sandwich" || !quote?.includes(ja(a.id)) || b.id!==pick.id || pick.id!==z.id ||
      pick.day!==after.day || pick.card?.kind!=="bullet" || p.board.food+1!==after.food)
    throw Error("回想の食料・発言・引いた弾が一致しません");
  const who=r.ids.indexOf(pick.id);
  const card=r.positions[r.timeline[found].position].state.hands[who].find(v=>v.key===pick.card!.key);
  const fired=r.positions[z.position].state;
  const q=fired.board.interrupt;
  if(!card||q?.type!=="shot"||q.by!==who||r.ids[q.target]!==a.id||
     !r.positions[z.position-1].state.hands[who].some(v=>v.serial===card.serial)||
     fired.hands[who].some(v=>v.serial===card.serial))throw Error("共有した相手を撃った弾が一致しません");
  return {giver:a.id,shooter:pick.id,quote,day:pick.day,today:fired.board.day,
    low:p.board.food,high:after.food};
}

export function recall(d:Director){
  const {giver,shooter,day,today}=recallEvidence(d.replay,d.c);
  if (d.c.page===3) {
    const bullet=bulletHistory(d.replay,d.c.recall!.shot).at(-1)!;
    const [first,thief,last]=bullet.route;
    if (bullet.route.length!==3 || first!==shooter || last!==shooter || bullet.target!==giver)
      throw Error("同じ弾が拾った本人に戻った記録がありません");
    d.shade(0,0,W,floor,["#191e36af","#4316346e","#050e23c5"]);
    tab(d,58,109,450,97,"回想　"+today+"日目");
    const x=d.replay.ids.indexOf(first)<d.replay.ids.indexOf(thief)?352:W-352;
    const direction=Math.sign(W/2-x);
    const when=(d.c.lead+(d.c.captionCuts?.[0].frame??43))/fps;
    const move=ease((d.t-.19)/.94)-ease((d.t-when-.41)/.87);
    const lost=d.t>when+.39;
    pawn(d,first,x,636,403,direction*.78,{mute:true});
    label(d,first,x-108,718,216,87);
    pawn(d,thief,W-x,636,403,-direction*.78,{out:lost,mute:true});
    label(d,thief,W-x-108,718,216,87,"",lost);
    islandCard(d,"bullet",W/2+direction*(move-.5)*416,435-128*Math.sin(Math.PI*move),311,day+"日目の弾");
    return;
  }
  const search=d.c.page===2;
  const id=search?shooter:giver;
  d.image("shore",0,0,W,floor);
  d.shade(0,0,W,floor,["#201333ab","#511b1445","#141127ed"]);
  tab(d,58,109,450,97,"回想　"+day+"日目");
  pawn(d,id,584,662,483,.74,{mood:"happy",mute:true});
  label(d,id,473,725,222,80);
  const turn=search?ease((d.t-2.03)/.27):1;
  d.group(()=>{
    d.g.translate(1318,439);
    const width=.03+.97*Math.abs(1-2*turn);
    d.g.scale(width,1);
    if(turn<.5){
      plate(d,-194,-241,388,482,navy);
      d.star(0,0,105,aqua);
    }else if(search)islandCard(d,"bullet",0,0,388,width>.6?"弾":"");
    else islandCard(d,"sandwich",0,0,388,"サンド");
  });
}

// ２人の最後の会話で、完成した日の構図をもう一度見せる。
export function raftMemory(d:Director){
  const {ids,day,seats}=raftBuilders(d.replay,d.c)!;
  const past=d.e.stage==="salon";
  d.image("shore",0,0,W,floor);
  d.shade(0,0,W,floor,["#2417388f","#f88e462e","#00253ddd"]);
  tab(d,63,107,past?424:284,96,(past?"回想　":"")+day+"日目");
  d.text("いかだ "+seats+"席目",W/2,177,92,white,"center","Display",885,16,edge);
  const swell=13*Math.sin(3*d.t);
  d.item("rafts",W/2,484+swell,445);
  ids.forEach((id,i)=>{
    const x=479+962*i;
    const hop=Math.sin(Math.PI*ease((d.t-i*.14)/.52));
    pawn(d,id,x,653-44*hop,425,i?-.78:.78,{mood:"happy",mute:past,signal:!past});
    label(d,id,x-108,731,216,85);
  });
}
