import type { Director } from "../director.js";
import { ease, W } from "../paint.js";
import { gifts, ja, muzzleTime, palette, type Clip } from "../script.js";
import { aqua, edge, floor, label, navy, paper, pawn, player, red, sun, tab, top, white } from "./skin.js";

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

function arrow(d:Director, a:number, z:number, y:number, color:string, activity:Activity) {
  const dir=Math.sign(z-a);
  const tip=z-dir*105, start=a+dir*102;
  const t=ease((d.t-(activity==="shoot"?muzzleTime:0))/.31);
  const x=start+(tip-start)*t;
  if (Math.abs(x-start)<40) return;
  const width=activity==="say"?11:15;
  for(const [pad,ink] of [[5,edge],[0,color]] as const){
    d.rect(Math.min(start,x-28*dir),y-width/2-pad,Math.abs(x-start)-28,width+pad*2,ink,5);
    d.shape([x-(40+pad)*dir,y-25-1.5*pad,x+(6+pad*2)*dir,y,x-(40+pad)*dir,y+25+1.5*pad],ink);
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
  d.shade(0,top,W,floor-top,[stage+"8c",stage+"31",stage+"64",edge+"fe"]);
  d.group(()=>{
    const g=d.g;
    g.translate(W/2,824);g.scale(1,.132);
    d.circle(0,0,1305,"#483023",edge,29);
    d.circle(0,0,1256,"#0e464c","#d3ae71",16);
    d.circle(0,0,1160,"#0e333d","#6b9d9a",9);
  });
  const lane=333;
  if(one && activity!=="watch")arrow(d,origin,destination,lane,talk?tint(from[0]):sun,activity);
  for(const [i,id] of ids.entries()){
    const seat=d.b.seats[i];
    const x=at(id),isFrom=from.includes(id),isTo=to.includes(id);
    const active=isFrom||isTo;
    const color=tint(id), away=!!seat.death&&!salon;
    const bottom=687;
    const size=away?146:isFrom?305:isTo?283:to.length?187:222;
    const direction=(isFrom?destination:origin)-x;
    const face=Math.max(-.86,Math.min(.86,direction/447));
    if(active&&!away){
      const radius=isFrom?163:148;
      d.circle(x,551,radius+8,color+(isFrom?"34":"16"));
      d.circle(x,551,radius,color+(isFrom?"4b":"23"),color+(isFrom?"e8":"a8"),isFrom?6:4);
      if(talk&&isFrom){
        d.rect(x-96,lane-36,192,72,color,24,edge,4);
        d.shape([x-14,lane+33,x,lane+49,x+14,lane+33],color);
        for(let j=0;j<3;j++){
          const h=9+(j===1?31:15)*(d.level+.3);
          d.rect(x-76+j*13,lane-h/2,8,h,edge,4);
        }
        d.text(from.length===1?"発言":"同時",x+22,lane-1,44,edge,"center","Heavy",116);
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
    d.group(()=>{
      if(!active&&!away)d.g.globalAlpha=to.length ? .56 : .8;
      pawn(d,id,x-10*kick,bottom,size,face,{out:away,signal:isFrom&&(talk?d.level>.69:!!kick),tilt:-.09*kick});
    });
    const w=active?207:away?239:155;
    if(active||away)label(d,id,x-w/2,755,w,active?83:62,away?"　脱落":"",away);
    else {
      d.rect(x-w/2,721,w,68,navy,18,color+"a1",3);
      d.text(ja(id),x,754,46,color,"center","Display");
    }
  }
}

// 見出しには話題、発言者の上には声の印、呼びかけの相手には「〜へ」を出す。
// 同時提出は実際の巡を照合し、画面で流す発言の順だけを示す。
export function conversation(d: Director) {
  const {c,e,b}=d, {from,to}=participants(c);
  const salon=e.stage==="salon",hook=c.scene==="hook",narrate=!c.source;
  const group=c.simultaneous;
  const pair=from.length===2;
  d.rect(0,0,W,top,navy);
  d.ribbon(-67,0,433,top,hook?red:salon?aqua:sun);
  d.text(hook?"このあと":salon?"感想戦":b.day+"日目",160,54,60,edge,"center","Display",287);
  d.text(c.label??(salon?"手札を見せ合ったあと":hook?"銃を持つのは紫":"島での相談"),401,54,52,
    white,"left","Heavy",917);
  if(group){
    const n=group.indexOf(c.event)+1;
    tab(d,1330,54,533,76,"同時提出　"+n+" / "+group.length,sun,.6);
  }else{
    const kind=narrate?"":pair?"声がそろう":salon?"全員で振り返る":"全員に公開";
    d.text(kind,1833,54,50,aqua,"right","Heavy",488);
  }
  seated(d,from,to,narrate?"watch":"say");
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
  const aside=c.detail;
  const title=c.title??(from.map(ja).join("と")+"の発言");
  const x=aside?74:W/2;
  const font=aside?74:82;
  if(card){
    const cx=aside?137:W/2-Math.min(734,72+[...title].length*font*.48);
    d.circle(cx,200,62,paper,edge,5);
    d.item(card,cx,199,102);
  }
  d.text(title,x+(card?(aside?152:74):0),198,font,white,aside?"left":"center","Display",
    (aside?904:1734)-(card?135:0),14,edge);
  if(aside)d.text(aside,1841,202,51,sun,"right","Heavy",823,10,edge);
}
