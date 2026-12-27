import { living } from "../../../../../../packages/shared/src/games/hellapagos/common.js";
import type { HellapagosBoard } from "../../../../../../packages/shared/src/games/hellapagos/types.js";
import { atSeat, cardName } from "../../decisions.js";
import type { Replay } from "../../replay.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { captionCues, crystalDelay, fps, ja, lastVoter, muzzleTime, palette, votesPerSecond } from "../script.js";
import { islandCard } from "./principles.js";
import { seated } from "./stage.js";
import { gearLine, strip } from "./deck.js";
import { aqua, edge, floor, header, label, sceneBase, navy, pale, paper, pawn, player, red, sun, tab, top, white } from "./skin.js";

// 投票先の列は開票された分のみ。棍棒を途中で装備しても、その時の投票記録の票数で扱う。
export function revealedVotes(b: HellapagosBoard) {
  const ballot=b.ballot;
  if(!ballot)return [];
  return ballot.submitted.flatMap(from=>{
    const to=ballot.revealed[from];
    return to===undefined?[]:[{from,to,weight:ballot.double===from?2:1}];
  });
}

export function vote(d: Director) {
  const {b,c}=d;
  const poll=b.ballot;
  if(!poll||!b.need) throw Error("投票の局面ではありません "+c.event);
  const entries=revealedVotes(b);
  const animate=c.label==="一斉開票";
  const last=animate?lastVoter(d.replay,c.event):undefined;
  const waiting=last!==undefined&&d.t<crystalDelay;
  const openAt=c.openAt??0;
  const n=last!==undefined?entries.length-Number(waiting):
    animate?Math.max(0,Math.min(entries.length,1+Math.floor((d.t-openAt)*votesPerSecond))):entries.length;
  const done=n===entries.length && !["vote","crystal"].includes(b.phase);
  const reveal=entries.slice(0,n);
  const id=(i: number)=>b.seats[i].id;
  const color=(i: number)=>palette[player(id(i))].color;
  const tally=(i: number)=>reveal.reduce((total,r)=>total+(r.to===i?r.weight:0),0);
  const candidates=[...poll.candidates].sort((a,b)=>a-b);
  const voters=[...poll.voters].sort((a,b)=>a-b);
  sceneBase(d);
  if(!animate&&!entries.length){
    d.text("投票で、誰を外す？",W/2,144,80,white,"center","Display",1143,17,edge);
    for(const [i,from] of voters.entries()){
      const pitch=1680/voters.length,x=120+pitch*(i+.5);
      const safe=!candidates.includes(from);
      const size=Math.min(336,pitch*.79);
      pawn(d,id(from),x,535,size,0,{mute:true});
      label(d,id(from),x-92,593,184,82);
      d.text(safe?"免除":"候補",x,722,61,safe?aqua:sun,"center","Display",pitch-32,11,edge);
    }
    return;
  }
  d.text(done?"投票結果":b.phase==="crystal"||waiting?"開票":"投票",W/2,127,79,white,"center","Display",1111,14,edge);
  const pitch=1632/candidates.length;
  for(const [i,to] of candidates.entries()){
    const x=144+pitch*(i+.5);
    const count=tally(to), nominated=done&&b.nominee===to;
    const size=Math.min(311,pitch*.7);
    pawn(d,id(to),x-82,507,size,.37,{mute:true});
    label(d,id(to),x-175,549,186,76);
    d.text(count+"票",x+pitch*.235,393,101,nominated?red:sun,"center","Display",pitch*.34,12,edge);
    const marks=reveal.filter(v=>v.to===to).flatMap(v=>Array.from({length:v.weight},()=>v.from));
    const spacing=Math.min(147,(pitch-99)/Math.max(1,marks.length));
    for(const [j,from] of marks.entries()){
      const dx=x+(j-(marks.length-1)/2)*spacing;
      d.rect(dx-spacing*.44,652,.88*spacing,90,color(from),20,edge,5);
      d.text(ja(id(from)),dx,696,61,edge,"center","Display",spacing*.8);
    }
    if(nominated)d.rect(x-pitch*.45,227,pitch*.90,561,"#ff7c6c11",38,red,8);
  }
}

export function exit(d: Director) {
  const { b,c,e,replay }=d;
  const old=replay.positions[e.position-1]?.state;
  const losses=b.seats.flatMap((seat,i)=>seat.death && !old?.board.seats[i].death?[i]:[]);
  if(!losses.length || !old)throw Error("脱落が発生した操作を指定してください "+c.event);
  const reason=b.seats[losses[0]].death!.reason;
  const whom=losses.map(i=>ja(b.seats[i].id)).join("・");
  const phase=d.t>.53;
  d.rect(0,0,W,floor,"#130d1dd7");
  for(let i=0;i<25;i++){
    const dx=(i*121+d.t*23)%2707-240;
    d.shape([dx,top,dx+28,top,dx-229,floor,dx-257,floor],"#ff6e6e0b");
  }
  const drop=ease((d.t-.26)/.67);
  losses.forEach((i,j)=>{
    const size=Math.min(304,1470/losses.length);
    const x=W/2 + (j-.5*(losses.length-1)) * (size+72);
    const y=466+drop*40;
    pawn(d,b.seats[i].id,x,y,size,0,{out:phase,tilt:-.15*drop,mute:true});
  });
  d.text(whom+"　脱落",W/2,588,102,red,"center","Display",1722,13,edge);
  d.text(reason + "　／　残り " + living(b).length + " 人",W/2,746,55,white,"center","Heavy",1741);
}

// 薬で奪われた時も、撃って取り返した時も同じ位置で残弾を追う。
export function ammunitionLeft(d:Director,id:string,after:boolean) {
  const seat=d.replay.ids.indexOf(id);
  const state=d.replay.positions[d.e.position-(after?0:1)].state;
  const n=state.hands[seat].filter(k=>k.kind==="bullet").length;
  const color=palette[player(id)].color;
  d.ribbon(-67,43,519,106,color);
  d.text(ja(id)+"の弾 "+n+"発",196,94,66,edge,"center","Display",356);
}

// 命中・防御を先取りしない。発砲と処理結果は別の操作。
export function shot(d: Director) {
  const { b,e,replay }=d;
  const q=b.interrupt;
  if(q?.type!=="shot"||e.move?.type!=="use"||e.move.mode!=="shoot")throw Error("発砲の局面を指定してください");
  const from=replay.ids[q.by],to=replay.ids[q.target];
  const fired=d.t>=muzzleTime;
  seated(d,[from],fired?[to]:[],"shoot");
  ammunitionLeft(d,from,fired);
  if(fired)d.text(ja(from)+" が "+ja(to)+" を撃つ",W/2,129,93,white,"center","Display",1030,17,edge);
}

// 手札キーは持ち主が変わるたびに更新される。収録後に実物の通し番号で移動先を確かめる。
export function receipts(r: Replay, event: number) {
  const e=r.timeline[event];
  if(!e?.move || !e.position)throw Error("手札が移動した局面を指定してください");
  const was=r.positions[e.position-1].state,now=r.positions[e.position].state;
  const source=new Map<number,string>();
  r.ids.forEach((id,i)=>{
    for(const c of [...was.hands[i],...was.gear[i]])source.set(c.serial,id);
  });
  return r.ids.flatMap((to,i)=>{
    const seat=atSeat(r,e.position,to);
    return r.ids.flatMap(from=>{
      if(from===to)return [];
      const cards=seat.cards.filter((_,j)=>source.get(now.hands[i][j].serial)===from);
      if(!cards.length)return [];
      return [{from,to,seat,acquired:{...seat,cards},previous:was.hands[i].length}];
    });
  });
}

// 睡眠薬は１枚使ってから、各対象の手札が１枚ずつ移る。
// 受取人の増減を対象別に繰り返すと、人数分だけ増えたように見えてしまう。
export function pillTransfers(r: Replay, event: number, list=receipts(r,event)) {
  const {move,id,position}=r.timeline[event];
  if(move?.type!=="use" || !id || move.mode!=="play")return;
  const before=r.positions[position-1].state.hands, after=r.positions[position].state.hands;
  const who=r.ids.indexOf(id);
  if(before[who].find(k=>k.key===move.key)?.kind!=="pills")return;
  const rows=list.map(({from,to,acquired})=>{
    const i=r.ids.indexOf(from);
    if(to!==id || !move.targets.includes(i) || acquired.cards.length!==1 || before[i].length!==after[i].length+1)
      throw Error("睡眠薬で奪った札が一致しません "+event);
    return {from,previous:before[i].length,now:after[i].length,card:acquired.cards[0]};
  });
  const previous=before[who].length, now=after[who].length;
  if(rows.length!==move.targets.length || now!==previous-1+rows.length)
    throw Error("睡眠薬を使った人の手札枚数が一致しません "+event);
  return {to:id,previous,now,rows};
}

function pills(d: Director, change: NonNullable<ReturnType<typeof pillTransfers>>) {
  const {to,previous,now,rows}=change;
  const tone=palette[player(to)];
  const right=1322;
  d.rect(right,283,535,531,tone.dark+"b9",28,tone.color,5);
  pawn(d,to,1587,466,194,-.55,{signal:true});
  label(d,to,1449,492,279,62,"の手札");
  const line=(y:number,title:string,value:string,color:string)=>{
    d.text(title,1387,y,43,white,"left","Heavy",240);
    d.text(value+"枚",1791,y,49,color,"right","Heavy",176);
  };
  line(567,"使用前",String(previous),pale);
  line(625,"睡眠薬","−1",red);
  line(683,"奪った札","＋"+rows.length,aqua);
  d.rect(1377,718,425,3,tone.color);
  line(762,"現在",String(now),sun);
  rows.forEach(({from,previous,now,card},i)=>{
    const y=548+(i-(rows.length-1)/2)*182;
    const dy=44*(1-ease((d.t-.14*i)/.42));
    d.rect(62,y-83,1054,166,"#142b42",19);
    pawn(d,from,173,y+43,140,.72,{mute:true});
    label(d,from,98,y+48,150,54);
    d.text("手札",389,y-36,36,pale);
    d.text(previous+" → "+now+" 枚",389,y+25,47,white,"center","Heavy",218);
    d.rect(554-dy,y-63,540,126,paper,16);
    d.item(card.kind,631-dy,y,108);
    d.text(card.name,707-dy,y,52,edge,"left","Heavy",369);
    d.text("→",1211-dy,y,100,sun);
  });
}

export function spoils(d: Director) {
  const {b,c}=d;
  const list=receipts(d.replay,c.event);
  if(!list.length)throw Error("他人に渡ったカードがありません "+c.event);
  const change=pillTransfers(d.replay,c.event,list);
  if(change && c.page){
    // 使用時に３枚の結果をまとめて明かさない。席の並びを維持したまま１枚ずつ開く。
    const count=c.page-1;
    if(count>change.rows.length)throw Error("奪った札の枚数を超えています");
    sceneBase(d);
    const last=change.rows[count-1];
    if(last?.card.kind==="bullet" && d.t>.24)ammunitionLeft(d,last.from,true);
    for(const [i,{from,card}] of change.rows.entries()){
      const x=373+i*587;
      const show=i<count;
      const now=i===count-1;
      const t=now ? ease(d.t/.22) : 1;
      label(d,from,x-129,255,258,85,"から");
      d.group(()=>{
        d.g.translate(x,548);
        d.g.scale(.06+.94*t,1);
        if(show)islandCard(d,card.kind,0,0,319,t>.65?card.name:"",now?sun:paper);
        else{
          d.rect(-159,-198,318,396,"#153858",31,pale,6);
          d.star(0,0,90,aqua);
        }
      });
    }
    return;
  }
  if(!change && list.length===1){
    const {from,to,acquired}=list[0];
    const left=d.replay.ids.indexOf(from)<d.replay.ids.indexOf(to);
    const departed=!!b.seats[d.replay.ids.indexOf(from)].death;
    const shown=acquired.cards.find(v=>v.kind===c.topicCard)??acquired.cards[0];
    const amount=acquired.cards.length;
    const wide=amount>1 && amount<=5;
    const margin=wide?258:409;
    sceneBase(d);
    if(shown.kind==="bullet")ammunitionLeft(d,to,d.t>=.72);
    for(const [id,x] of [[from,left?margin:W-margin],[to,left?W-margin:margin]] as const){
      const out=id===from&&departed;
      pawn(d,id,x,608,387,x<960 ? .7 : -.7,{out});
      label(d,id,x-107,693,214,82,"",out);
    }
    const start=shown.kind==="basket" && c.captionCuts?.length ? (c.lead+c.captionCuts[0].frame)/fps:0;
    const move=ease((d.t-start)/1.31);
    const x=960+(left?1:-1)*244*(move-(wide?1:.5));
    if(wide){
      // １枚目の弾を中心に、実際に移動した残りの札を２枚ずつ開く。
      const cues=captionCues(c);
      const rest=acquired.cards.filter(v=>v!==shown).reverse();
      for(const [i,card] of rest.entries()){
        const row=Math.floor(i/2);
        const at=cues[1+row]?.begin??(1+row)*fps;
        const k=pop((d.t-at/fps-.12*(i%2))/.4);
        if(k>0)d.item(card.kind,960+(i%2?1:-1)*(232+row*196)*k,389,(201-35*row)*k);
      }
    }
    islandCard(d,shown.kind,x,386,wide?241:281,shown.name);
    const caption=amount>1?ja(from)+"の手札"+amount+"枚":shown.name;
    d.text(d.t<start?"未使用":(left?"":"←　")+caption+(left?"　→":""),960,701,69,sun,"center","Display",758,12,edge);
    return;
  }
  header(d,b,"札の移動");
  d.rect(0,top,W,floor-top,"#091427ed");
  d.text(c.title??"誰の手に渡った？",70,204,65,white,"left","Display",1032);
  const detail=change?"睡眠薬で１人から１枚ずつ":"手札と、装備していた銃の移動先";
  d.text(c.detail??detail,1833,207,38,aqua,"right","Heavy",708);
  if(change)return pills(d,change);
  const one=list.length===1;
  const height=one?271:Math.min(244,544/list.length);
  list.forEach(({from,to,acquired,seat,previous},i)=>{
    const y=287+(i+.5)*height;
    const dy=49*(1-ease((d.t-.08*i)/.45));
    const size=Math.min(height-27,175);
    d.rect(63,y-height*.47,1796,.94*height,"#142b42",18);
    const dead=!!b.seats[d.replay.ids.indexOf(from)].death;
    pawn(d,from,172,y+size*.31,size,.72,{mute:true,out:dead});
    pawn(d,to,546+dy*.5,y+size*.31,size,-.7,{mute:true,signal:true});
    label(d,from,95,y+size*.32,156,Math.min(69,height*.31),"",dead);
    label(d,to,466+dy*.5,y+size*.32,156,Math.min(69,height*.31));
    d.text("→",358-dy,y,99,sun);
    tab(d,690,y-37,180,64,acquired.cards.length+"枚",sun);
    d.text(previous+" → "+seat.cards.length+" 枚",781,y+49,37,pale,"center","Heavy",194);
    strip(d,acquired,916+dy,y,903,height-22);
  });
  if(one){
    const {seat,to}=list[0];
    d.rect(64,582,1792,227,navy,21);
    d.text(ja(to)+"の手札　"+seat.cards.length+"枚",96,627,42,white,"left","Display",581);
    d.text(gearLine(seat),1820,627,37,aqua,"right","Heavy",1062);
    strip(d,seat,93,730,1730,140);
  }
}

export function exchange(d: Director) {
  const { e,c,replay }=d;
  const m=e.move;
  if(!m||!e.id||!["give","trade","accept","dismiss"].includes(m.type)) throw Error("受け渡しを指定してください");
  const before=replay.positions[e.position-1].state;
  const offer=m.type==="accept"||m.type==="dismiss"?before.trades.find(t=>t.id===m.id):undefined;
  const from=offer?.from??replay.ids.indexOf(e.id);
  const to=offer?.to??(m.type==="give"||m.type==="trade"?m.target:-1);
  const a=replay.ids[from],z=replay.ids[to];
  if(!z)throw Error("交換相手がいません");
  const first=offer?.keys??(m.type==="give"||m.type==="trade"?m.keys:[]);
  const second=m.type==="accept"?m.keys:[];
  const body=m.type==="give"?"譲渡":m.type==="trade"?"伏せて交換を提案":m.type==="accept"?"交換成立":"交換の取り消し";
  sceneBase(d);
  if(m.type!=="give"||c.title)d.text(c.title??body,W/2,145,65,white,"center","Display",1045);
  const direction=Math.sign(to-from);
  const left=direction>0?a:z, right=direction>0?z:a;
  const key=c.flipAt!==undefined && d.t>c.flipAt+.14 && first.length===1 &&
    before.hands[from].some(k=>k.key===first[0] && k.kind==="key");
  for(const [id,x] of [[left,310],[right,1610]] as const){
    const surprise=key && id===z;
    const recoil=surprise?Math.sin(Math.PI*ease((d.t-c.flipAt!-.14)/.42)):0;
    pawn(d,id,x+direction*24*recoil,618-28*recoil,319,x<960?.8:-.8,{
      signal:id===a||!!second.length,tilt:direction*.1*recoil,mood:surprise?"surprised":undefined,
    });
  }
  label(d,left,213,683,192,75);
  label(d,right,1513,683,192,75);
  const band=(i:number,keys:number[],dir:number,y:number)=>{
    const cards=keys.map(k=>before.hands[i].find(card=>card.key===k)!);
    d.text(dir>0?"→":"←",W/2,y+42,63,sun);
    const str=cards.map(v=>cardName(v.kind)).join("・");
    const x=W/2+(pop(d.t/.4)-1)*dir*91;
    const k=cards[0].kind;
    d.item(k,x-319,y-30,104);
    d.text(str,x-241,y-26,51,white,"left","Heavy",625);
  };
  if(c.flipAt===undefined)band(from,first,direction,405);
  else {
    const elapsed=d.t-c.flipAt;
    const open=elapsed>=0;
    const card=before.hands[from].find(k=>k.key===first[0])!;
    if(card.kind==="bullet" && open)ammunitionLeft(d,z,true);
    const x=W/2-direction*218*(1-ease(d.t/.53));
    d.text(direction>0?"→":"←",W/2,652,81,sun);
    d.group(()=>{
      d.g.translate(x,409);
      const width=.05+.95*ease(Math.abs(elapsed)/.18);
      d.g.scale(width*1.32,1.32);
      d.rect(-135,-165,270,330,open?paper:"#233f61",24,open?sun:pale,7);
      if(open){
        d.item(card.kind,0,-39,202);
        if(width>.66)d.text(cardName(card.kind),0,107,54,edge,"center","Display",251);
      }else{
        d.rect(-116,-147,232,294,"#0c2441",14,"#6298b1",4);
        d.star(72,-104,23,aqua);
        d.star(-72,104,23,aqua);
        if(width>.3)d.text("？",0,0,147,sun,"center","Display");
      }
    });
  }
  if(second.length)band(to,second,-direction,608);
  else if(m.type==="trade")d.text("希望　"+m.requested+"枚",W/2,590,51,pale);
  if(c.detail)d.text(c.detail,W/2,779,47,aqua,"center","Heavy",1680);
}
