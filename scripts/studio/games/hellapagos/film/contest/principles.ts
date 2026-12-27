import { living } from "../../../../../../packages/shared/src/games/hellapagos/common.js";
import { weather } from "../../decisions.js";
import { type HellapagosKind } from "../../../../../../packages/shared/src/games/hellapagos/cards.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { piece } from "../piece.js";
import { fps } from "../script.js";
import { portionFrame } from "./supplies.js";
import { seatX } from "./stage.js";
import { actionPicture, aqua, edge, floor, label, navy, pale, paper, pawn, plate, player, red, sun, white } from "./skin.js";

export function closeUp(d: Director) {
  const { c, b, clock, level } = d;
  const gun = c.prop === "pistol";
  const z = gun ? ease(d.t/2.4) : 1-ease(d.t/1.8);
  d.shade(0,0,W,floor,gun ? ["#18143e82","#0c112c35","#090b22e0"] : ["#ffde803e","#fffabe2c","#05133384"]);
  d.group(()=>{
    d.g.translate(1298,442);
    d.g.scale(1+z*.085,1+z*.085);
    piece(d,player(c.speaker),0,382,822,{time:clock,level,mood:c.mood,face:-.72,prop:c.prop});
  });
  d.ribbon(-43,43,407,99,gun?"#ff7367":sun);
  d.text(d.sky==="storm"?"嵐の日":b.day+"日目",162,90,68,navy,"center","Display",318);
}

// 取引の申し出。弾は持ち主の手元に残る。次の寄りでも話者の向きを変えない。
export function requestBullet(d: Director) {
  const { c, replay, b } = d;
  const holder = c.to![0];
  const toward = Math.sign(seatX(replay.ids, c.speaker) - seatX(replay.ids, holder));
  const x = W/2 - toward*384, y = W/2 + toward*384;
  const scale = 1 + .04 * ease(d.p);
  d.shade(0,0,W,floor,["#18143e82","#0c112c35","#090b22e0"]);
  d.group(()=>{
    d.g.translate(W/2, floor/2);
    d.g.scale(scale, scale);
    d.g.translate(-W/2, -floor/2);
    pawn(d,holder,x,652,474,toward*.86,{mood:"worried",mute:true});
    pawn(d,c.speaker,y,659,594,-toward*.86,{signal:d.level>.6});
    const hand = x + toward*185;
    d.circle(hand,512,105,paper,edge,8);
    d.item("bullet",hand,512,182);
    label(d,holder,x-123,729,246,90);
    label(d,c.speaker,y-123,729,246,90);
  });
  d.ribbon(-43,43,407,99,"#ff7367");
  d.text(d.sky==="storm"?"嵐の日":b.day+"日目",162,90,68,navy,"center","Display",318);
}

export function instruction(d:Director) {
  const { c, replay } = d;
  const order=c.page===2;
  d.shade(0,0,W,floor,["#05192ddd","#05162791","#030e20e8"]);
  d.text(c.title!,W/2,186,order?93:108,order?sun:white,"center","Display",1728,18,edge);
  for(const [i,id] of replay.ids.entries()){
    const x=seatX(replay.ids,id);
    const y=608+(order?0:47*(1-pop((d.t-.043*i)/.46)));
    pawn(d,id,x,y,346,(2-i)*.25,{signal:order,mute:true});
    label(d,id,x-101,692,202,81);
  }
}

function lead(d:Director,text:string,ink=white){
  d.text(text,W/2,178,85,ink,"center","Display",1722,14,edge);
}

export function islandCard(d:Director,kind:HellapagosKind|"rafts"|"wood",x:number,y:number,w:number,
  name:string,color=paper) {
  plate(d,x-w/2,y-w*.62,w,w*1.24,color,w*.084);
  d.item(kind,x,y-w*.135,w*.76);
  if(name)d.text(name,x,y+w*.394,w*.2,edge,"center","Display",w*.88);
}

function jobs(d:Director) {
  const page=d.c.page??0;
  if(page===4 || page===5){
    const today=page===5;
    const n=today ? weather(d.b).rain : 3;
    lead(d,today ? "今日の雨量　"+n : "明日とあさっての雨量　"+n);
    d.group(()=>{
      d.rect(259,279,474,357,edge,31);
      d.g.clip();
      actionPicture(d,"water",259,279,474,357);
    });
    d.text("→",888,453,109,sun);
    d.text("水汲み１回",496,729,62,white,"center","Display",492,12,edge);
    for(let j=0;j<n;j++){
      const k=pop((d.t-.18*j-.3)/.38);
      if(k>0)d.item("water",1363+237*(j-(n-1)/2),456,208*k);
    }
    d.text("水 ＋"+n,1363,729,75,sun,"center","Display",547,12,edge);
    return;
  }
  const opts=[
    ["fish","釣り","食料 ＋１〜３"],
    ["water","水汲み","雨の量だけ"],
    ["chop","伐採","木６本で１席"],
    ["search","船あさり","手札 ＋１枚"],
  ] as const;
  lead(d,"１日に１人、どれか１つ");
  opts.forEach(([action,name,result],i)=>{
    const active=page===0 || i===(page===1 ? (d.t<1.96 ? 0 : 1) : page);
    const x=300+i*440, y=465+(active?0:20);
    const learned=page>0 && active;
    d.group(()=>{
      if(!active)d.g.globalAlpha=.58;
      plate(d,x-192,y-200,384,403,active?paper:navy,32);
      d.group(()=>{
        d.rect(x-180,y-188,360,262,navy,21);
        d.g.clip();
        actionPicture(d,action,x-180,y-188,360,262);
      });
      d.text(name,x,y+137,67,active?edge:white,"center","Display",344);
    });
    if(learned) d.text(result,x,741,49,active?sun:pale,"center","Heavy",403,9,edge);
  });
}

function seats(d:Director){
  const n=d.replay.ids.length;
  const before=d.c.page!==1;
  const drop=before ? 0 : ease((d.t-1.26)/.46);
  const fewer=drop>.45;
  const count=fewer ? n-2 : n;
  lead(d,before?"全員が乗れるいかだ":count+"人なら、"+count+"席",before?white:sun);
  for(let i=0;i<n;i++){
    const x=seatX(d.replay.ids,d.replay.ids[i]);
    const vanish=(i===0 || i===n-1)?drop:0;
    d.group(()=>{
      d.g.globalAlpha=1-vanish;
      const y=550+123*vanish;
      // 架空の脱落者を示さないよう、席数の例では全員同じシルエットにする。
      d.circle(x,y-204,99,"#e5f1ef",navy,8);
      d.rect(x-137,y-101,274,138,"#e5f1ef",71,navy,8);
      d.item("rafts",x,y+57,245);
    });
  }
}

function portions(d:Director){
  const { b,c }=d;
  const launch=c.rule==="provisions",page=c.page??0;
  const n=living(b).length;
  const empty=launch && page===1;
  const paid=b.phase==="dusk";
  const previous=paid ? d.replay.positions[d.e.position-1].state.board : b;
  const take=!launch && page===1 ? ease((d.t*fps-portionFrame(c)+1)/25) : launch?1:0;
  const shown=launch ? 3 : 2;
  lead(d,launch?"出航には、もう１食ずつ":"毎晩の配給");
  for(const [i,[kind,name,start,current]] of ([
    ["water","水",previous.water,b.water],["food","食料",previous.food,b.food],["rafts","いかだ",previous.rafts,b.rafts],
  ] as const).entries()){
    if(i>=shown)break;
    const x=W/2+(i-(shown-1)/2)*548;
    const available=paid ? current : start-(i===2 ? 0 : launch || page===1 ? n : 0);
    const short=available<n;
    const reveal= !launch || i<2 || empty;
    if(!reveal)continue;
    plate(d,x-240,267,480,424,navy);
    d.item(kind,x-99,381,149);
    d.text(name,x+77,382,61,white,"center","Display",210);
    if(!launch && !page){
      d.text("１人に１つ",x,557,65,sun,"center","Display",426);
    }else if(!launch){
      d.text(start,x-120,556,105,pale,"center","Digits");
      d.text("→",x,556,69,white);
      if(take>0)d.text(available,x+124,556,91+18*take,aqua,"center","Digits");
    }else{
      d.text(available,x-51,556,141,short?red:aqua,"center","Digits");
      d.text("/ "+n,x+99,566,62,pale,"center","Heavy",156);
    }
  }
}

function pocket(d:Director){
  const who=d.c.focus!;
  const hand=d.state.hands[d.replay.ids.indexOf(who)];
  lead(d,"手札は自分だけの秘密");
  const pitch=Math.min(340,1250/hand.length);
  pawn(d,who,321,703,440,.66,{mute:true});
  for(const i of hand.keys()){
    const x=1210+(i-(hand.length-1)*.5)*pitch;
    const f=ease((d.t-.12*i)/.49);
    d.group(()=>{
      d.g.translate(x,514+71*(1-f));
      d.g.rotate((i-(hand.length-1)/2)*.069);
      plate(d,-pitch*.46,-202,pitch*.92,404,"#18355b",26);
      d.rect(-pitch*.415,-185,pitch*.83,370,"#0b2543",17,"#72adbe",6);
      d.star(0,0,99,"#63bbb8");
    });
  }
}

function lesson(d:Director,title:string,left:string,right:string,kind:"shot"|"vote"){
  const y=489;
  lead(d,title);
  if(kind==="shot") islandCard(d,"gun",520,y,335,left);
  else d.text(left,503,y,100,sun,"center","Display",729);
  d.text("→",960,y,123,white);
  d.text(right,1393,y,104,red,"center","Display",796,14,edge);
}

// 一枚の絵で一つの判断を扱う。後で誰が脱落するかは例に使わない。
export function principle(d:Director){
  const {c,replay}=d;
  const rules=["escape","seats","deadline","jobs","pocket","firearm","portions","provisions","scarcity","bottle"];
  if(!c.rule || !rules.includes(c.rule))return false;
  d.shade(0,0,W,floor,["#06192bcd","#05162e95","#071326f6"]);
  switch(c.rule){
    case "escape":
      d.image("voyage",0,0,W,floor);
      d.shade(0,0,W,floor,["#091d36b0","#17284814","#051a31b8"]);
      lead(d,"島を出られた人が勝ち",sun);
      for(const [i,id] of replay.ids.entries()){
        const x=seatX(replay.ids,id),y=681+10*Math.sin(1.9*d.t+2.4*i);
        pawn(d,id,x,y,332,(2-i)*.21,{mood:"happy",signal:true,mute:true});
      }
      break;
    case "seats":seats(d);break;
    case "deadline":
      d.image("weather",0,0,W,floor,0,2,1,3);
      d.shade(0,0,W,floor,["#1417333d","#080f2780","#0a152a6b"]);
      d.rain(135);
      d.text("嵐の日が、最終日",960,435,133,sun,"center","Display",1726,23,edge);break;
    case "jobs":jobs(d);break;
    case "bottle":
      lead(d,"水が足りないとき");
      islandCard(d,"bottle",522,509,321,"水ボトル");
      d.text("→",902,505,105,pale);
      d.text("１人を救える",1375,503,100,sun,"center","Display",787,15,edge);
      break;
    case "pocket":pocket(d);break;
    case "firearm":
      if(!c.page)lesson(d,"撃たれて防げなければ","銃","脱落","shot");
      else{
        lead(d,"１発撃つには");
        islandCard(d,"gun",630,499,352,"銃");
        d.text("＋",960,498,99,white);
        const arc=1-pop(d.t/.47);
        islandCard(d,"bullet",1290,499+arc*88,352,"弾 １枚",sun);
      }
      break;
    case "portions":case "provisions":portions(d);break;
    case "scarcity":
      if(c.page)lesson(d,"誰も助けなければ","投票","脱落","vote");
      else{
        lead(d,"夜の配給の例　５人に４食");
        for(const [i,id] of replay.ids.entries()){
          const x=seatX(replay.ids,id);
          pawn(d,id,x,523,276,(2-i)*.28,{mood:"worried",mute:true});
        }
        for(let i=0;i<4;i++)d.item("food",960+(i-1.5)*322,682,214);
      }
      break;
    default: return false;
  }
  return true;
}
