import { living, shortage, supplyNames } from "../../../../packages/shared/src/games/hellapagos/common.js";
import type { HellapagosBoard } from "../../../../packages/shared/src/games/hellapagos/types.js";
import { atSeat, cardName } from "../../decisions.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { ja, palette, votesPerSecond } from "../script.js";
import { strip } from "./deck.js";
import { aqua, edge, floor, header, label, pale, paper, pawn, player, red, sun, top, white } from "./skin.js";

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
  const n=animate?Math.min(entries.length,1+Math.floor(d.t*votesPerSecond)):entries.length;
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
  const verdict = b.phase==="crystal" ? "水晶玉の票を待つ" : !done ? (n?"開票中":"秘密投票") :
    b.nominee!==null ? ja(id(b.nominee))+"を指名" : b.phase==="tie" ? "同票　リーダーが決める" : "投票結果";
  d.text(verdict,1837,193,54,done?red:white,"right","Display",785);
  const topY=327;
  d.rect(1036,282,3,473,"#38536f");
  d.text("投票者",83,273,34,pale,"left");
  d.text("誰を外す？",566,273,34,pale,"left");
  d.text("得票",1100,273,34,pale,"left");
  const voters=[...reveal.map(x=>x.from),...poll.voters.filter(i=>!reveal.some(x=>x.from===i))];
  voters.forEach((from,i)=>{
    const v=reveal.find(row=>row.from===from);
    const y=topY+19+i*91;
    d.rect(70,y-41,899,82,i%2?"#193146":"#152639",12);
    pawn(d,id(from),130,y+37,75,.57,{mute:true});
    d.text(ja(id(from)),217,y,44,color(from),"center","Display");
    if(from===poll.double || from===poll.crystal){
      const marks=[from===poll.double?"棍棒":"",from===poll.crystal?"水晶玉":""].filter(Boolean);
      d.text(marks.join("・"),354,y,30,pale,"center","Heavy",178);
    }
    d.text("→",492,y,49,v?white:"#5b748c");
    if(!v) {
      d.text(poll.crystal===from?"開票後に投票":"非公開",696,y,36,pale);
      return;
    }
    const offset=animate?64*(1-ease((d.t-i/votesPerSecond)/.27)):0;
    label(d,id(v.to),572+offset,y,175,62);
    d.text(v.weight+" 票",876,y,42,v.weight>1?sun:white);
  });
  poll.candidates.forEach((to,i)=>{
    const count=tally(to);
    const y=topY+19+i*91;
    const nominated=done&&b.nominee===to;
    if(nominated || (done && b.phase==="tie" && poll.tied.includes(to)))d.rect(1081,y-41,751,82,"#ff525227",12,red,3);
    d.text(ja(id(to)),1162,y,48,color(to),"center","Display");
    d.rect(1234,y-10,406,20,"#32445a",9);
    if(count)d.rect(1234,y-10,406*count/Math.max(total,1),20,color(to),9);
    d.text(entries.length?String(count):"?",1761,y,57,nominated?red:paper,"center","Digits",81);
  });
  const note=c.detail ?? (b.phase==="crystal" ? ja(id(poll.crystal!))+"は水晶玉で開票後に投票" :
    b.phase==="tie" && done ? "リーダーの"+ja(id(b.leader))+"が同票から１人を指名" :
    done && b.nominee!==null ? "指名後もカードで救済できる" : "指名したい相手に投票。自分には入れられない");
  d.text(note,W/2,794,39,aqua,"center","Heavy",1768);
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
  const start=.62;
  const kick=d.t>start?Math.exp(-7*(d.t-start)):0;
  header(d,b,"射撃");
  d.rect(0,top,W,floor-top,"#240e1fde");
  d.shape([0,top,1030,top,868,615,0,615],palette[player(from)].dark+"ae");
  d.shape([1065,top,W,top,W,615,903,615],palette[player(to)].dark+"9b");
  pawn(d,from,337-29*kick,484,338,.89,{signal:true,tilt:-.15*kick});
  pawn(d,to,1584,484,338,-.9);
  label(d,from,230,535,192,75);
  label(d,to,1481,535,192,75);
  d.text(ja(from)+" が "+ja(to)+" を撃つ",956,216,69,white,"center","Display",777,11,edge);
  d.item("gun",701-36*kick,388,215);
  const launch=ease((d.t-start)/.31);
  d.rect(842,381,launch*459,14,sun,5);
  if(launch)d.shape([825+launch*459,338,897+launch*459,388,825+launch*459,438],sun);
  if(kick)d.star(821,366,kick*110,white);
  d.text("弾丸を１枚消費",955,537,46,sun,"center","Heavy",662,8,edge);
  d.text(ja(to)+"の手札",74,692,48,white,"left","Display",330);
  d.text(shield?"防御できる":"防御できない",76,765,39,shield?aqua:red,"left","Heavy",316);
  strip(d,seat,419,711,1437,202);
  return c.detail ?? "トタン板を持っていれば、１発を防げる";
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
  pawn(d,a,310,618,319,.8,{signal:true});
  pawn(d,z,1610,618,319,-.8,{signal:!!second.length});
  label(d,a,213,683,192,75);
  label(d,z,1513,683,192,75);
  const band=(i:number,keys:number[],dir:number,y:number)=>{
    const cards=keys.map(k=>before.hands[i].find(card=>card.key===k)!);
    d.text(dir>0?"→":"←",W/2,y+42,63,sun);
    const str=cards.map(v=>cardName(v.kind)).join("・");
    const x=W/2+(pop(d.t/.4)-1)*dir*91;
    const k=cards[0].kind;
    d.item(k,x-319,y-30,104);
    d.text(str,x-241,y-26,51,white,"left","Heavy",625);
  };
  band(from,first,1,405);
  if(second.length)band(to,second,-1,608);
  else if(m.type==="trade")d.text("希望　"+m.requested+"枚",W/2,590,51,pale);
  d.text(c.detail??"中身は当事者以外には非公開",W/2,779,47,aqua,"center","Heavy",1680);
  return body;
}
