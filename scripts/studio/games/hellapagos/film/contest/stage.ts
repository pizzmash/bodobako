import { cardName } from "../../decisions.js";
import type { Director } from "../director.js";
import { ease, W } from "../paint.js";
import { fps, gifts, ja, muzzleTime, palette, type Clip } from "../script.js";
import { aqua, edge, floor, label, navy, paper, pawn, player, red, sun, white } from "./skin.js";

// 会話も譲渡も発砲も、席の左右は初めに紹介した順。脱落しても席を詰めない。
export function seatX(ids: string[], id: string) {
  const i=ids.indexOf(id);
  if (i===-1) throw Error("着席していない人です " + id);
  return W*(i+.5)/ids.length;
}

export function participants(c: Pick<Clip,"speaker"|"second"|"to"|"partner"|"focus">) {
  const from: string[] = c.speaker==="NARRATOR" ? (c.focus?[c.focus]:[]) : [c.speaker];
  if(c.second)from.push(c.second.speaker);
  const to: string[] = c.to ?? (c.partner&&!c.second ? [c.partner] : []);
  return {from,to};
}

const tint=(id:string)=>palette[player(id)].color;
type Activity="say"|"shoot"|"watch";

function projectile(d:Director,a:number,z:number,y:number) {
  const dir=Math.sign(z-a);
  const start=a+dir*102;
  const x=start+(z-dir*105-start)*ease((d.t-muzzleTime)/.31);
  if (Math.abs(x-start)<40) return;
  for(const [pad,ink] of [[5,edge],[0,sun]] as const){
    d.rect(Math.min(start,x-28*dir),y-7-pad,Math.abs(x-start)-28,14+pad*2,ink,5);
    d.shape([x-(40+pad)*dir,y-25-1.5*pad,x+(6+pad*2)*dir,y,x-(40+pad)*dir,y+25+1.5*pad],ink);
  }
}

function call(d:Director,x:number,y:number,color:string) {
  d.rect(x-86,y-39,172,77,color,31,edge,5);
  d.shape([x-20,y+32,x,y+55,x+20,y+32],color);
  for(let j=-3;j<=3;j++){
    const h=11+(51-11*Math.abs(j))*d.level*(.86+.14*Math.sin(10*d.t+j));
    d.rect(x+j*18-6,y-h/2,12,h,edge,6);
  }
}

// 宛先を特定できない発言はほかの４人を均等に見せる。名指しした相手だけを照らす。
export function seated(d:Director,from:string[],to:string[],activity:Activity="say") {
  const {ids}=d.replay;
  const salon=d.e.stage==="salon";
  const talk=activity==="say",one=from.length===1&&to.length===1;
  const stage=activity==="shoot" ? "#41172a" : "#0b2638";
  const at=(id:string)=>seatX(ids,id);
  const mean=(list:string[])=>list.length?list.reduce((sum,id)=>sum+at(id),0)/list.length:W/2;
  const destination=mean(to), origin=mean(from);
  d.shade(0,0,W,floor,[stage+"8c",stage+"31",stage+"64",edge+"fe"]);
  d.group(()=>{
    const g=d.g;
    g.translate(W/2,824);g.scale(1,.132);
    d.circle(0,0,1305,"#483023",edge,29);
    d.circle(0,0,1256,"#0e464c","#d3ae71",16);
    d.circle(0,0,1160,"#0e333d","#6b9d9a",9);
  });
  const lane=333;
  if(one && activity==="shoot")projectile(d,origin,destination,lane);
  if(one && talk){
    // 言葉は点で結ぶ。発砲時の弾道とは異なる形と色にする。
    const steps=Math.max(3,Math.round((Math.abs(origin-destination)-220)/34));
    const direction=Math.sign(destination-origin);
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      const x=origin+110*direction+(destination-origin-220*direction)*t;
      const y=lane-17*Math.sin(Math.PI*t);
      d.circle(x,y,6,tint(from[0]),edge,2);
    }
  }
  for(const [i,id] of ids.entries()){
    const seat=d.b.seats[i];
    const x=at(id),isFrom=from.includes(id),isTo=to.includes(id);
    const active=isFrom||isTo;
    const color=tint(id), away=!!seat.death&&!salon;
    const bottom=687;
    // 解説が２人の判断を並べるときは同じ大きさで見せる。
    const primary=isFrom || (isTo && activity==="watch");
    const size=away?146:primary?334:isTo?299:to.length?200:238;
    const direction=(isFrom?destination:origin)-x;
    const face=Math.max(-.86,Math.min(.86,direction/447));
    if(active&&!away){
      const radius=primary?163:148;
      d.circle(x,551,radius+8,color+(primary?"34":"16"));
      d.circle(x,551,radius,color+(primary?"4b":"23"),color+(primary?"e8":"a8"),primary?6:4);
      if(talk&&isFrom){
        call(d,x,lane-16,color);
      }else if(talk&&isTo){
        d.rect(x-90,lane-35,180,70,navy,24,color,5);
        d.text(ja(id)+"へ",x,lane,46,color,"center","Heavy",151);
      }else if(activity==="shoot"){
        d.rect(x-91,lane-36,182,72,isFrom?navy:red,21,isFrom?color:edge,5);
        if(isFrom){
          d.item("gun",x-32,lane,82);
          d.text("銃",x+47,lane,47,white,"center","Heavy");
          if(one&&d.t>=muzzleTime)d.star(x+90*Math.sign(destination-origin),lane,91*Math.exp(-9*(d.t-muzzleTime)),white);
        }else d.text("標的",x,lane,46,edge,"center","Heavy");
      }
    }
    const kick=activity==="shoot"&&isFrom&&d.t>=muzzleTime?Math.sign(destination-origin)*Math.exp(-9*(d.t-muzzleTime)):0;
    const reaction=activity!=="shoot" ? undefined : isFrom ? "confident" :
      isTo ? (d.t<muzzleTime+.74 ? "surprised" : "worried") : undefined;
    d.group(()=>{
      if(!active&&!away)d.g.globalAlpha=to.length ? .56 : .8;
      pawn(d,id,x-10*kick,bottom,size,face,{out:away,mood:reaction,signal:isFrom&&(talk?d.level>.69:!!kick),tilt:-.09*kick});
    });
    const w=active?207:away?239:155;
    if(active||away)label(d,id,x-w/2,755,w,active?83:62,away?"　脱落":"",away);
    else {
      d.rect(x-w/2,721,w,68,navy,18,color+"a1",3);
      d.text(ja(id),x,754,46,color,"center","Display");
    }
  }
}

// 「青が紫のミルを使うよう勧める」など、話題の札と話者の持ち物は別。
// 受け渡し前に持ち主を変えない。本文を先読みせず、音声と同じ区切りで更新する。
function heldCards(d:Director) {
  const {c,replay}=d;
  const elapsed=Math.round(d.t*fps)-c.lead;
  const beat=c.captionCuts?.filter(cut=>cut.frame<=elapsed).length??0;
  const at=c.holdings!.filter(k=>(k.cue??0)<=beat).at(-1)?.cue??0;
  // 呼びかけの順番が変わっても、札の並びは本人の左右関係を保つ。
  const show=c.holdings!.filter(k=>(k.cue??0)===at)
    .sort((a,b)=>replay.ids.indexOf(a.id)-replay.ids.indexOf(b.id));
  if(!show.length)return false;
  const one=show.every(k=>k.id===show[0].id);
  const y=190;
  const styles=show.map(({id,kind},i)=>{
    const count=d.state.hands[replay.ids.indexOf(id)].filter(card=>card.kind===kind).length;
    const name=cardName(kind)+(count>1?" ×"+count:"");
    const owner=!one||!i;
    const size=show.length===1?74:62;
    return {id,kind,name,owner,size,width:(owner?184:0)+150+Math.min(441,name.length*size)};
  });
  const gap=45;
  const width=styles.reduce((x,s)=>x+s.width,0)+(styles.length-1)*gap;
  const scale=Math.min(1,1560/width);
  d.group(()=>{
    d.g.translate(W/2,y);
    d.g.scale(scale,scale);
    let x=-width/2;
    for(const {id,kind,name,owner,size,width:w} of styles){
      const badge=x+(owner?184:0);
      if(owner)label(d,id,x,3,171,78);
      d.item(kind,badge+71,-4,134);
      d.text(name,badge+151,-4,size,white,"left","Display",444,13,edge);
      x+=w+gap;
    }
  });
  return true;
}

// 話題の札と見出しは同じ位置を使い、同時に読ませない。
export function conversation(d: Director) {
  const {c,e,b}=d, {from,to}=participants(c);
  const salon=e.stage==="salon",hook=c.scene==="hook",narrate=!c.source;
  seated(d,from,to,narrate?"watch":"say");
  d.ribbon(-67,43,433,106,hook?red:salon?aqua:d.sky==="storm"?"#ff856d":sun);
  d.text(hook?"このあと":salon?"感想戦":b.day+"日目",160,94,64,edge,"center","Display",287);
  if(c.received){
    const list=gifts(d.replay,c)!;
    const stock=d.state.hands[d.replay.ids.indexOf(c.speaker)];
    const kept=!hook && list.length===2 && list.every(k=>k.kind==="bullet") &&
      stock.filter(card=>card.kind==="bullet").length===3;
    // 本編では、元から持っていた弾を中央に残して２人から届く２発と区別する。
    if(kept){
      const x=seatX(d.replay.ids,c.speaker);
      d.circle(x,625,53,edge,tint(c.speaker),6);
      d.item("bullet",x,625,83);
    }
    list.forEach(({from,to,kind},i)=>{
      const a=seatX(d.replay.ids,from),z=seatX(d.replay.ids,to);
      const t=ease((d.t-.11-.26*i)/.94);
      const x=a+(z+(kept?127:71)*(i*2-1)-a)*t;
      const y=584+(kept?41:29)*t-145*Math.sin(t*Math.PI);
      d.circle(x,y,56,edge,tint(from),6);
      d.item(kind,x,y,87);
    });
  }
  const card=c.topicCard;
  const title=c.title??(card?cardName(card):"");
  const elapsed=Math.round(d.t*fps)-c.lead;
  const waiting=c.delayTitle && elapsed<c.captionCuts![0].frame;
  if(c.holdings && (!c.delayTitle || waiting) && heldCards(d))return;
  if(waiting)return;
  if(title){
    const x=card ? 1058 : W/2;
    if(card){
      const cx=x-116-Math.min(503,39*[...title].length);
      d.circle(cx,171,79,paper,edge,6);
      d.item(card,cx,171,142);
    }
    d.text(title,x,171,78,white,"center","Display",card?988:1154,15,edge);
  }
}
