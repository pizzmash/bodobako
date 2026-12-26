import { living, shortage, supplyNames } from "../../../../packages/shared/src/games/hellapagos/common.js";
import type { HellapagosBoard } from "../../../../packages/shared/src/games/hellapagos/types.js";
import { atSeat, cardName } from "../../decisions.js";
import type { Replay } from "../../replay.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { crystalDelay, ja, lastVoter, muzzleTime, palette, votesPerSecond } from "../script.js";
import { seated } from "./stage.js";
import { gearLine, strip } from "./deck.js";
import { aqua, edge, floor, header, label, navy, pale, paper, pawn, player, red, sun, tab, top, white } from "./skin.js";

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
  const total=reveal.reduce((sum,r)=>sum+r.weight,0);
  header(d,b,"第"+b.round+"回投票");
  d.rect(0,top,W,floor-top,"#061323ed");
  const need=(b.voyage?"航海の":"今日の")+supplyNames[b.need]+"が"+shortage(b,b.need)+"人分不足";
  d.text(need,70,196,56,sun,"left","Display",904);
  const verdict = !n?"秘密投票":b.phase==="crystal"||waiting ? "水晶玉の票を待つ" : !done ? (n?"開票中":"秘密投票") :
    b.nominee!==null ? ja(id(b.nominee))+"を指名" : b.phase==="tie" ? "同票　リーダーが決める" : "投票結果";
  d.text(verdict,1837,193,54,done?red:white,"right","Display",785);
  const voters=[...poll.voters].sort((a,b)=>a-b);
  const candidates=[...poll.candidates].sort((a,b)=>a-b);
  const step=Math.min(144,456/Math.max(voters.length,candidates.length));
  const yAt=(i:number)=>302+step*(i+.5);
  const height=step*.905;
  d.rect(1036,261,3,485,"#38536f");
  d.text("投票者",89,267,39,pale,"left");
  d.text(n?"誰を外す？":"選べる相手",542,267,39,pale,"left");
  d.text(n?"得票":"投票の条件",1100,267,39,pale,"left");
  voters.forEach((from,i)=>{
    const v=reveal.find(row=>row.from===from);
    const y=yAt(i);
    d.rect(70,y-height/2,899,height,i%2?"#193146":"#152639",16);
    if(from===last)d.rect(70,y-height/2,899,height,"#ffce1626",16,sun,4);
    const size=Math.min(height-6,114);
    pawn(d,id(from),144,y+size/2,size,.57,{mute:true});
    d.text(ja(id(from)),249,y,53,color(from),"center","Display");
    if(from===poll.double || from===poll.crystal){
      const marks=[from===poll.double?"棍棒":"",from===poll.crystal?"水晶玉":""].filter(Boolean);
      d.text(marks.join("・"),379,y,36,pale,"center","Heavy",157);
    }
    d.text("→",506,y,51,v||!n?white:"#5b748c");
    if(!v){
      if(!n){
        const choices=candidates.filter(z=>from!==z);
        const text=choices.map(z=>ja(id(z))).join("・");
        d.text(text+(choices.length===1?" だけ":" から選ぶ"),756,y,50,choices.length===1?white:sun,"center","Heavy",376);
      }else d.text(poll.crystal===from?"開票後に投票":"非公開",749,y,41,pale);
      return;
    }
    const start=last===undefined?openAt+entries.findIndex(row=>row.from===from)/votesPerSecond:from===last?crystalDelay:-1;
    const offset=animate?55*(1-ease((d.t-start)/.27)):0;
    label(d,id(v.to),574+offset,y,173,Math.min(87,height-14));
    d.text(v.weight+" 票",881,y,52,v.weight>1?sun:white);
  });
  if(!n){
    d.text("自分には投票できない",1102,374,52,white,"left","Heavy",722);
    d.text("候補　"+candidates.map(i=>ja(id(i))).join("・"),1102,501,55,sun,"left","Display",734);
    if(poll.double!==null)
      d.text(ja(id(poll.double))+"は棍棒で２票",1102,631,51,white,"left","Heavy",731);
  }else candidates.forEach((to,i)=>{
    const count=tally(to);
    const y=yAt(i);
    const nominated=done&&b.nominee===to;
    if(nominated || (done && b.phase==="tie" && poll.tied.includes(to)))
      d.rect(1081,y-height/2,751,height,"#ff525227",16,red,3);
    d.text(ja(id(to)),1162,y,58,color(to),"center","Display");
    d.rect(1234,y-16,406,32,"#32445a",12);
    if(count)d.rect(1234,y-16,406*count/Math.max(total,1),32,color(to),12);
    d.text(count,1761,y,73,nominated?red:paper,"center","Digits",91);
  });
  const note=waiting ? ja(id(last))+"は先に開いた票を見てから投票できる" :
    n<entries.length ? "最多票で指名　同票ならリーダーが決定" :
    c.detail ?? (b.phase==="crystal" ? ja(id(poll.crystal!))+"は水晶玉で開票後に投票" :
    b.phase==="tie" && done ? "リーダーの"+ja(id(b.leader))+"が同票から１人を指名" :
    done && b.nominee!==null ? "指名後もカードで救済できる" : "自分を外す票は入れられない");
  d.text(note,W/2,796,45,aqua,"center","Heavy",1768);
  return verdict;
}

export function exit(d: Director) {
  const { b,c,e,replay }=d;
  const old=replay.positions[e.position-1]?.state;
  const losses=b.seats.flatMap((seat,i)=>seat.death && !old?.board.seats[i].death?[i]:[]);
  if(!losses.length || !old)throw Error("脱落が発生した操作を指定してください "+c.event);
  const reason=b.seats[losses[0]].death!.reason;
  const whom=losses.map(i=>ja(b.seats[i].id)).join("・");
  const phase=d.t>.53;
  header(d,phase?b:old.board,"脱落");
  d.rect(0,top,W,floor-top,"#130d1deb");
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
  return c.detail ?? (b.outcome ? b.outcome.reason : "手札の行き先は、脱落した理由で決まる");
}

// 命中・防御を先取りしない。発砲と処理結果は別の操作。
export function shot(d: Director) {
  const { b,c,e,replay }=d;
  const q=b.interrupt;
  if(q?.type!=="shot"||e.move?.type!=="use"||e.move.mode!=="shoot")throw Error("発砲の局面を指定してください");
  const from=replay.ids[q.by],to=replay.ids[q.target];
  const seat=atSeat(replay,e.position,to);
  const shield=seat.cards.some(v=>v.modes.includes("block"));
  const fired=d.t>=muzzleTime;
  const before=replay.positions[e.position-1].state.board;
  header(d,fired?b:before,"射撃");
  seated(d,[from],fired?[to]:[],"shoot");
  if(!fired){
    d.text(ja(from)+"が銃を構える",W/2,198,76,white,"center","Display",1640,14,edge);
    return "誰を狙う？";
  }
  d.text(ja(from)+" が "+ja(to)+" を撃つ",72,198,78,white,"left","Display",870,14,edge);
  d.text(ja(to)+(shield?"はトタン板で防げる":"は防げない"),1847,201,61,shield?aqua:"#ff867d","right","Heavy",840,13,edge);
  return c.detail ?? "マヒしていなければ、トタン板で１発を防げる";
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
  header(d,b,"札の移動");
  d.rect(0,top,W,floor-top,"#091427ed");
  d.text(c.title??"誰の手に渡った？",70,204,65,white,"left","Display",1032);
  const change=pillTransfers(d.replay,c.event,list);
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
  const { e,b,c,replay }=d;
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
  header(d,b,"受け渡し");
  d.rect(0,top,W,floor-top,"#061523e0");
  d.text(c.title??body,W/2,216,65,white,"center","Display",1672);
  const direction=Math.sign(to-from);
  const left=direction>0?a:z, right=direction>0?z:a;
  pawn(d,left,310,618,319,.8,{signal:left===a||!!second.length});
  pawn(d,right,1610,618,319,-.8,{signal:right===a||!!second.length});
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
    const x=W/2-direction*218*(1-ease(d.t/.53));
    d.text(direction>0?"→":"←",W/2,652,81,sun);
    d.group(()=>{
      d.g.translate(x,445);
      const width=.05+.95*ease(Math.abs(elapsed)/.18);
      d.g.scale(width,1);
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
  d.text(c.detail??"中身は当事者以外には非公開",W/2,779,47,aqua,"center","Heavy",1680);
  return body;
}
