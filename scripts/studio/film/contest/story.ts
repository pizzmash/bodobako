import { decisionAt } from "../../decisions.js";
import type { Replay } from "../../replay.js";
import type { Director } from "../director.js";
import { ease, W } from "../paint.js";
import { ja, palette, trustChange, type Shot } from "../script.js";
import { aqua, edge, floor, label, navy, pale, panel, paper, pawn, plate, player, red, sun, tab, white } from "./skin.js";
import { seatX } from "./stage.js";

// 本人が他の１人につけた点数。起点を初日の点数と取り違えないよう、１回の変化だけを示す。
export function confidence(d:Director){
  const {focus,replay,c}=d;
  const v=trustChange(replay,c)!;
  const a=seatX(replay.ids,focus)<seatX(replay.ids,v.target)?301:1619;
  const z=W-a;
  const col=palette[player(focus)].color;
  const t=ease((d.t-.54)/.72),decreased=v.after<v.before;
  d.rect(0,0,W,floor,"#08152adb");
  tab(d,64,103,333,91,d.b.day+"日目",col);
  d.text(c.title??v.label,455,101,66,white,"left","Display",1305);
  for(const [x,id] of [[a,focus],[z,v.target]] as const){
    d.circle(x,412,209,palette[player(id)].dark+"50");
    pawn(d,id,x,603,390,Math.sign(W/2-x)*.8,{mute:true});
    label(d,id,x-114,662,228,84);
  }
  d.text(ja(focus)+" から "+ja(v.target)+" への信頼度",W/2,271,57,white,"center","Display",846);
  const past="earlier" in v && v.earlier;
  if(past){
    d.text(past.day+"日目",653,346,36,pale);
    d.text(past.value,653,438,126,aqua,"center","Digits");
    d.text("→",813,434,78,white);
  }
  const left=past?966:702, right=past?1277:1214;
  d.text("直前",left,346,36,pale);
  d.text("今回",right,346,36,pale);
  d.text(v.before,left,445,126,pale,"center","Digits");
  d.text("→",(left+right)/2,433,81,white);
  d.text(v.after,right,445,126+15*t,decreased?"#ff8b73":aqua,"center","Digits");
  const x=575,w=770;
  d.rect(x,557,w,55,"#364963",18);
  d.rect(x,557,w*v.before/100,55,"#8296ac",18);
  const now=v.before+(v.after-v.before)*t;
  if(now>0)d.rect(x,557,w*now/100,55,decreased?red:aqua,18);
  d.text(c.detail??"本人が申告した点数　100点満点",W/2,731,43,pale,"center","Heavy",930);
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
  d.rect(0,0,W,floor,"#07172be0");
  label(d,focus,65,99,190,85);
  d.text(c.title??"弾をもらうための２つの約束",313,98,67,white,"left","Display",1470);
  for(const [i,row] of rows.entries()){
    const y=313+i*239;
    const tint=palette[row.to].color;
    const slide=27*(1-ease((d.t-.11*i)/.36));
    d.rect(64,y-105,1792,210,panel,26,tint,5);
    pawn(d,row.to,195,y+30,133,.51,{mute:true});
    label(d,row.to,107,y+58,176,65,"へ");
    d.text("「"+row.text+"」",348+slide,y,70,white,"left","Display",874);
    const order=row.spare.slice().sort((a,b)=>Number(a===common)-Number(b===common));
    for(const [j,id] of order.entries()){
      const x=1383+294*j,hit=shots.has(id);
      const shade=hit?"#ef645b":id===common?sun:pale;
      d.rect(x-137,y-87,274,174,hit?"#512236":navy,18,shade,hit?6:3);
      label(d,id,x-90,y-33,180,69);
      d.text(hit?"撃った":"残す約束",x,y+45,43,shade,"center","Display");
    }
  }
  d.text(c.detail??(common?"両方に名前があるのは "+ja(common):"発言は全員に公開"),W/2,743,54,sun,"center","Display",1755);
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
  const v=recallEvidence(d.replay,d.c);
  const {giver,shooter,day,today}=v;
  d.rect(0,0,W,floor,"#091629e9");
  tab(d,64,105,294,91,"回想",sun);
  d.text(d.c.title??"あの弾を、どうやって手に入れた？",415,102,69,white,"left","Display",1433);
  const middle=[ja(giver)+"が分けた",ja(shooter)+"が船で拾った",ja(giver)+"を撃った"];
  const bottom=["食料 "+v.low+" → "+v.high,"１発の弾","同じ弾"];
  for(const [i,kind] of (["sandwich","bullet","gun"] as const).entries()){
    const x=337+622*i;
    const y=415+25*(1-ease((d.t-.14*i)/.31));
    plate(d,x-259,y-218,518,451,paper,24);
    d.text((i===2?today:day)+"日目",x,y-158,47,edge,"center","Heavy");
    d.item(kind,x,y-19,194);
    d.text(middle[i],x,y+114,50,edge,"center","Display",486);
    d.text(bottom[i],x,y+186,44,navy);
    if(i<2)d.text("→",x+311,y,71,sun);
  }
  d.text(ja(shooter)+"「"+v.quote+"」",W/2,749,55,aqua,"center","Heavy",1750);
}
